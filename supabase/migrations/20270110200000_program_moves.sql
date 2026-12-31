-- Recorrer, pausar y reanudar un programa (ADR-079). Parte 3c.
--
-- Solo se mueve lo programado: lo hecho, lo empezado y lo que ya pasó se queda igual.
-- Copiar una semana no está aquí: usa `delivery.apply_calendar_changes`, que ya existe.
-- Repetible: se puede correr más de una vez.

alter table delivery.program_enrollments
  add column if not exists gaps             jsonb   not null default '[]',
  add column if not exists is_end_fixed     boolean not null default false,
  add column if not exists paused_from      date,
  add column if not exists paused_until     date,
  add column if not exists paused_end_date  date,
  add column if not exists pause_request_id uuid,
  add column if not exists last_move        jsonb,
  add column if not exists goal_name        text,
  add column if not exists goal_date        date;
comment on column delivery.program_enrollments.gaps is
  'Días que se recorrió, en orden: [{"from":"2027-01-04","days":7}]. Con esto se sabe en qué semana va.';
comment on column delivery.program_enrollments.is_end_fixed is 'El coach decidió conservar la fecha final.';
comment on column delivery.program_enrollments.paused_until is
  'El día que vuelve. Null con paused_from = pausa sin fecha; mientras tanto end_date es 9999-12-31.';
comment on column delivery.program_enrollments.paused_end_date is 'Cuándo terminaba, mientras está en pausa sin fecha.';
comment on column delivery.program_enrollments.last_move is 'Lo último que se movió y cómo estaba antes. Sirve para deshacer.';
comment on column delivery.program_enrollments.goal_date is 'Competencia u otra meta. Solo se usa para avisar.';
alter table delivery.program_enrollments drop constraint if exists program_enrollments_goal_check;
alter table delivery.program_enrollments add constraint program_enrollments_goal_check
  check ((goal_name is null) = (goal_date is null) and char_length(btrim(goal_name)) between 1 and 60);
alter table delivery.program_enrollments drop constraint if exists program_enrollments_pause_check;
alter table delivery.program_enrollments add constraint program_enrollments_pause_check
  check (paused_until is null or (paused_from is not null and paused_until > paused_from));

alter table delivery.assignments add column if not exists move_request_id uuid;
comment on column delivery.assignments.move_request_id is 'El último cambio que la recorrió, para deshacerlo.';


-- =============================================================================
-- Funciones internas
-- =============================================================================

-- El día del calendario que le toca a un día del programa, con todo lo que se ha recorrido.
create or replace function delivery.plan_day(p_day date, p_gaps jsonb)
returns date language plpgsql immutable set search_path = '' as $$
declare
  v_gap jsonb;
begin
  for v_gap in select g from jsonb_array_elements(p_gaps) with ordinality x (g, n) order by n loop
    if p_day >= (v_gap ->> 'from')::date then p_day := p_day + (v_gap ->> 'days')::integer; end if;
  end loop;
  return p_day;
end;
$$;

-- Bloquea a los atletas de esos programas. Falla si alguno no es del coach o el atleta no está activo.
create or replace function delivery.lock_enrollments(p_tenant uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 50 then
    raise exception 'Elige de 1 a 50 programas' using errcode = '22023';
  end if;
  if (select count(*) from delivery.program_enrollments e where e.id = any (p_ids) and e.tenant_id = p_tenant)
     <> (select count(distinct x) from unnest(p_ids) x) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform delivery.lock_athletes(p_tenant, array(select distinct e.athlete_user_id
    from delivery.program_enrollments e where e.id = any (p_ids)), array['active']);
  if exists (select 1 from delivery.program_enrollments e where e.id = any (p_ids) and e.status <> 'active') then
    raise exception 'Ese programa ya terminó' using errcode = 'P0002';
  end if;
end;
$$;

-- Dos programas principales no pueden cubrir los mismos días.
create or replace function delivery.check_main(p_enrollment_id uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from delivery.program_enrollments m join delivery.program_enrollments e
      on e.tenant_id = m.tenant_id and e.athlete_user_id = m.athlete_user_id and e.id <> m.id
    where m.id = p_enrollment_id and m.is_main and m.status = 'active' and e.is_main and e.status = 'active'
      and e.start_date <= m.end_date and e.end_date >= m.start_date) then
    raise exception 'Ya sigue un programa principal en esas fechas' using errcode = 'PT409';
  end if;
end;
$$;

-- Recorre un programa desde un día. p_end: 'extend' termina después; 'keep' conserva el final y quita
-- lo que ya no cabe. Con p_pause regresa lo que esa pausa escondió o movió, también lo suelto.
create or replace function delivery.move_enrollment(
  p_row delivery.program_enrollments, p_from date, p_days integer, p_end text, p_loose boolean,
  p_request_id uuid, p_pause uuid
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_end   date := p_row.end_date + case when p_end = 'extend' then p_days else 0 end;
  v_start date := p_row.start_date + case when p_from <= p_row.start_date then p_days else 0 end;
begin
  if v_start > v_end then
    raise exception 'Ya no cabe ninguna rutina antes del final' using errcode = '22023';
  end if;
  update delivery.assignments a set
    scheduled_date = a.scheduled_date + case when a.scheduled_date >= p_from then p_days else 0 end,
    planned_date = a.planned_date + case when a.planned_date >= p_from then p_days else 0 end,
    status = 'scheduled', cancel_request_id = null, move_request_id = p_request_id, updated_at = now()
  where a.tenant_id = p_row.tenant_id and a.athlete_user_id = p_row.athlete_user_id
    and (a.status = 'scheduled' or (a.status = 'cancelled' and a.cancel_request_id = p_pause))
    and (a.scheduled_date >= p_from or a.planned_date >= p_from)
    and (a.enrollment_id = p_row.id or (a.enrollment_id is null and a.move_request_id is distinct from p_request_id
      and (p_loose or p_pause in (a.cancel_request_id, a.move_request_id))));

  update delivery.program_enrollments set end_date = v_end, start_date = v_start,
    is_end_fixed = is_end_fixed or p_end = 'keep', updated_at = now() where id = p_row.id;
  update delivery.assignments set status = 'cancelled', cancel_request_id = p_request_id, updated_at = now()
  where enrollment_id = p_row.id and status = 'scheduled' and move_request_id = p_request_id and scheduled_date > v_end;

  perform delivery.check_main(p_row.id);
  perform delivery.check_day_limit(p_row.tenant_id, array[p_row.athlete_user_id], array(
    select a.scheduled_date from delivery.assignments a where a.tenant_id = p_row.tenant_id
      and a.athlete_user_id = p_row.athlete_user_id and a.move_request_id = p_request_id and a.status = 'scheduled'));
  perform delivery.emit_program_event('AssignmentRescheduled', p_row.tenant_id, p_row.athlete_user_id, array(
    select a.id from delivery.assignments a where a.tenant_id = p_row.tenant_id
      and a.athlete_user_id = p_row.athlete_user_id and a.move_request_id = p_request_id and a.status = 'scheduled'
      and (a.enrollment_id = p_row.id or a.enrollment_id is null)));
end;
$$;

-- Cómo estaba antes de moverlo, para deshacer.
create or replace function delivery.move_note(
  p_row delivery.program_enrollments, p_request_id uuid, p_kind text, p_from date, p_days integer
)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('request_id', p_request_id, 'kind', p_kind, 'from', p_from, 'days', p_days, 'at', now(),
    'prev', jsonb_build_object('gaps', p_row.gaps, 'start_date', p_row.start_date, 'end_date', p_row.end_date,
      'is_end_fixed', p_row.is_end_fixed, 'paused_from', p_row.paused_from, 'paused_until', p_row.paused_until,
      'paused_end_date', p_row.paused_end_date, 'pause_request_id', p_row.pause_request_id));
$$;

-- Regresa a como estaba antes del último cambio.
create or replace function delivery.undo_move(p_row delivery.program_enrollments)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_request uuid := (p_row.last_move ->> 'request_id')::uuid;
  v_kind    text := p_row.last_move ->> 'kind';
  v_days    integer := (p_row.last_move ->> 'days')::integer;
  v_first   date := (p_row.last_move ->> 'from')::date + v_days;
  v_prev    jsonb := p_row.last_move -> 'prev';
  v_pause   uuid := (v_prev ->> 'pause_request_id')::uuid;
  -- Reanudar una pausa sin fecha: al deshacer se vuelve a esconder.
  v_hide    boolean := v_kind = 'resume' and v_prev ->> 'paused_until' is null;
  v_ids     uuid[];
begin
  with back as (
    update delivery.assignments a set
      scheduled_date = a.scheduled_date - case when v_kind <> 'pause_open' and a.scheduled_date >= v_first then v_days else 0 end,
      planned_date = a.planned_date - case when v_kind <> 'pause_open' and a.planned_date >= v_first then v_days else 0 end,
      status = case when v_hide then 'cancelled' else 'scheduled' end,
      cancel_request_id = case when v_hide then v_pause end, move_request_id = v_pause, updated_at = now()
    where a.tenant_id = p_row.tenant_id and a.athlete_user_id = p_row.athlete_user_id
      and (a.enrollment_id = p_row.id or a.enrollment_id is null)
      and ((a.status = 'scheduled' and a.move_request_id = v_request)
        or (a.status = 'cancelled' and a.cancel_request_id = v_request))
    returning a.id
  ) select array_agg(id) into v_ids from back;

  update delivery.program_enrollments set gaps = v_prev -> 'gaps', start_date = (v_prev ->> 'start_date')::date,
    end_date = (v_prev ->> 'end_date')::date, is_end_fixed = (v_prev ->> 'is_end_fixed')::boolean,
    paused_from = (v_prev ->> 'paused_from')::date, paused_until = (v_prev ->> 'paused_until')::date,
    paused_end_date = (v_prev ->> 'paused_end_date')::date, pause_request_id = v_pause, last_move = null, updated_at = now()
  where id = p_row.id;
  perform delivery.check_main(p_row.id);
  perform delivery.check_day_limit(p_row.tenant_id, array[p_row.athlete_user_id],
    array(select a.scheduled_date from delivery.assignments a where a.id = any (v_ids) and a.status = 'scheduled'));
  perform delivery.emit_program_event(case when v_hide then 'AssignmentCancelled' else 'AssignmentRescheduled' end,
    p_row.tenant_id, p_row.athlete_user_id, v_ids);
end;
$$;

-- Si un programa en pausa se quita, lo suelto que se escondió con él vuelve a su día.
create or replace function delivery.release_loose(p_row delivery.program_enrollments, p_from date)
returns void language sql security definer set search_path = '' as $$
  update delivery.assignments a set status = 'scheduled', cancel_request_id = null, updated_at = now()
  where a.tenant_id = p_row.tenant_id and a.athlete_user_id = p_row.athlete_user_id and a.enrollment_id is null
    and a.status = 'cancelled' and a.cancel_request_id = p_row.pause_request_id and a.scheduled_date >= p_from
    and not exists (select 1 from delivery.program_enrollments e where e.athlete_user_id = p_row.athlete_user_id
      and e.pause_request_id = p_row.pause_request_id and e.id <> p_row.id and e.status = 'active');
$$;


-- =============================================================================
-- RPC del coach
-- =============================================================================

-- Mueve hacia adelante lo que falta de uno o varios programas.
create or replace function delivery.move_program(
  p_request_id uuid, p_enrollment_ids uuid[], p_from date, p_days integer, p_end text, p_loose boolean default false
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_row    delivery.program_enrollments;
begin
  perform delivery.lock_enrollments(v_tenant, p_enrollment_ids);
  if p_request_id is null or p_days is null or p_days not between 1 and 180 or p_loose is null
     or coalesce(p_end, '') not in ('extend', 'keep') then
    raise exception 'Cambios inválidos' using errcode = '22023';
  end if;
  perform delivery.check_date(p_from);
  for v_row in select * from delivery.program_enrollments e where e.id = any (p_enrollment_ids)
      and e.last_move ->> 'request_id' is distinct from p_request_id::text order by e.id loop
    if v_row.paused_from is not null and coalesce(v_row.paused_until > (now() at time zone 'UTC')::date, true) then
      raise exception 'Está en pausa: reanúdalo primero' using errcode = 'PT409';
    end if;
    if p_from > v_row.end_date then
      raise exception 'Ese programa termina antes' using errcode = '22023';
    end if;
    if p_end = 'extend' then perform delivery.check_date(v_row.end_date + p_days); end if;
    update delivery.program_enrollments set last_move = delivery.move_note(v_row, p_request_id, 'move', p_from, p_days),
      gaps = gaps || jsonb_build_object('from', p_from, 'days', p_days),
      paused_from = null, paused_until = null, pause_request_id = null
    where id = v_row.id;
    perform delivery.move_enrollment(v_row, p_from, p_days, p_end, p_loose, p_request_id, null);
  end loop;
end;
$$;

-- Pausa desde un día. Con p_until ya se sabe cuándo vuelve y lo demás se recorre de una vez.
-- Sin p_until, lo que falta se esconde hasta reanudar: no cuenta como falta.
create or replace function delivery.pause_program(
  p_request_id uuid, p_enrollment_ids uuid[], p_from date, p_until date default null,
  p_end text default 'extend', p_loose boolean default false
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_row    delivery.program_enrollments;
  v_days   integer := p_until - p_from;
begin
  perform delivery.lock_enrollments(v_tenant, p_enrollment_ids);
  if p_request_id is null or p_loose is null or coalesce(p_end, '') not in ('extend', 'keep')
     or v_days not between 1 and 180 then
    raise exception 'Cambios inválidos' using errcode = '22023';
  end if;
  perform delivery.check_date(p_from);
  for v_row in select * from delivery.program_enrollments e where e.id = any (p_enrollment_ids)
      and e.last_move ->> 'request_id' is distinct from p_request_id::text order by e.id loop
    if v_row.paused_from is not null and coalesce(v_row.paused_until > (now() at time zone 'UTC')::date, true) then
      raise exception 'Ya está en pausa' using errcode = 'PT409';
    end if;
    if p_from > v_row.end_date then
      raise exception 'Ese programa termina antes' using errcode = '22023';
    end if;

    if p_until is not null then
      if p_end = 'extend' then perform delivery.check_date(v_row.end_date + v_days); end if;
      update delivery.program_enrollments set last_move = delivery.move_note(v_row, p_request_id, 'pause', p_from, v_days),
        gaps = gaps || jsonb_build_object('from', p_from, 'days', v_days),
        paused_from = p_from, paused_until = p_until, pause_request_id = p_request_id
      where id = v_row.id;
      perform delivery.move_enrollment(v_row, p_from, v_days, p_end, p_loose, p_request_id, null);
    else
      update delivery.assignments a set status = 'cancelled', cancel_request_id = p_request_id, updated_at = now()
      where a.tenant_id = v_tenant and a.athlete_user_id = v_row.athlete_user_id and a.status = 'scheduled'
        and a.scheduled_date >= p_from and (a.enrollment_id = v_row.id or (p_loose and a.enrollment_id is null));
      update delivery.program_enrollments set last_move = delivery.move_note(v_row, p_request_id, 'pause_open', p_from, 0),
        paused_from = p_from, paused_until = null, pause_request_id = p_request_id,
        paused_end_date = v_row.end_date, end_date = date '9999-12-31', updated_at = now()
      where id = v_row.id;
      perform delivery.check_main(v_row.id);
      perform delivery.emit_program_event('AssignmentCancelled', v_tenant, v_row.athlete_user_id, array(
        select a.id from delivery.assignments a where a.athlete_user_id = v_row.athlete_user_id
          and a.cancel_request_id = p_request_id and (a.enrollment_id = v_row.id or a.enrollment_id is null)));
    end if;
  end loop;
end;
$$;

-- Dice qué día vuelve. También cambia la fecha de una pausa que ya tenía una: antes o después.
create or replace function delivery.resume_program(
  p_request_id uuid, p_enrollment_ids uuid[], p_on date, p_end text default 'extend'
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_row    delivery.program_enrollments;
  v_new    delivery.program_enrollments;
  v_from   date;
  v_days   integer;
  v_end    text;
begin
  perform delivery.lock_enrollments(v_tenant, p_enrollment_ids);
  if p_request_id is null or coalesce(p_end, '') not in ('extend', 'keep') then
    raise exception 'Cambios inválidos' using errcode = '22023';
  end if;
  perform delivery.check_date(p_on);
  for v_row in select * from delivery.program_enrollments e where e.id = any (p_enrollment_ids)
      and e.last_move ->> 'request_id' is distinct from p_request_id::text order by e.id loop
    if v_row.paused_from is null or v_row.paused_until < (now() at time zone 'UTC')::date - 1 then
      raise exception 'No está en pausa' using errcode = 'PT409';
    end if;
    v_from := coalesce(v_row.paused_until, v_row.paused_from);
    v_days := p_on - v_from;
    if p_on < v_row.paused_from or p_on = v_row.paused_until or p_on - v_row.paused_from > 366 then
      raise exception 'Fecha inválida' using errcode = '22023';
    end if;
    -- Volver antes no regresa lo que ya no cabía si conservó la fecha final.
    v_end := case when v_days < 0 and v_row.is_end_fixed then 'keep' else p_end end;

    v_new := v_row;
    if v_row.paused_until is null then
      v_new.end_date := v_row.paused_end_date;
      v_new.gaps := v_row.gaps || jsonb_build_object('from', v_row.paused_from, 'days', v_days);
    else
      v_new.gaps := jsonb_set(v_row.gaps, '{-1,days}', to_jsonb((v_row.gaps #>> '{-1,days}')::integer + v_days));
    end if;
    if v_end = 'extend' then perform delivery.check_date(v_new.end_date + v_days); end if;
    update delivery.program_enrollments set last_move = delivery.move_note(v_row, p_request_id, 'resume', v_from, v_days),
      gaps = v_new.gaps, end_date = v_new.end_date, paused_end_date = null, pause_request_id = p_request_id,
      paused_from = case when p_on > v_row.paused_from then v_row.paused_from end,
      paused_until = case when p_on > v_row.paused_from then p_on end
    where id = v_row.id;
    perform delivery.move_enrollment(v_new, v_from, v_days, v_end, false, p_request_id, v_row.pause_request_id);
  end loop;
end;
$$;

-- Competencia u otra meta. Sin nombre ni fecha, la quita. Solo sirve para avisar.
create or replace function delivery.set_program_goal(p_enrollment_ids uuid[], p_name text, p_date date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_name   text := nullif(btrim(p_name), '');
begin
  perform delivery.lock_enrollments(v_tenant, p_enrollment_ids);
  if (v_name is null) <> (p_date is null) or char_length(v_name) > 60 then
    raise exception 'Escribe el nombre y la fecha' using errcode = '22023';
  end if;
  if p_date is not null then
    if p_date not between (now() at time zone 'UTC')::date - 1 and (now() at time zone 'UTC')::date + 730 then
      raise exception 'Fecha inválida' using errcode = '22023';
    end if;
  end if;
  update delivery.program_enrollments set goal_name = v_name, goal_date = p_date, updated_at = now()
  where id = any (p_enrollment_ids) and tenant_id = v_tenant;
end;
$$;


-- =============================================================================
-- Funciones que ya existían: solo cambia lo indicado
-- =============================================================================

-- Cambia: cuenta lo que se ha recorrido.
create or replace function delivery.program_want(p_enrollment delivery.program_enrollments, p_plan jsonb, p_from date)
returns table (day_id uuid, week smallint, day date, workout_id uuid, version integer, snapshot_id uuid,
  title text, discipline text, minutes smallint)
language sql immutable set search_path = '' as $$
  select x.day_id, x.week, d.day, x.workout_id, x.version, x.snapshot_id, x.title, x.discipline, x.minutes
  from jsonb_to_recordset(p_plan) x (day_id uuid, week smallint, "offset" integer, workout_id uuid, version integer,
    snapshot_id uuid, title text, discipline text, minutes smallint)
  cross join lateral (select delivery.plan_day(p_enrollment.anchor_date + x."offset", p_enrollment.gaps) as day) d
  where d.day between greatest(p_from, p_enrollment.start_date) and p_enrollment.end_date;
$$;

-- Cambia: uno en pausa sin fecha termina de una vez, y el movimiento anterior ya no se deshace.
create or replace function delivery.close_enrollment(
  p_enrollment delivery.program_enrollments, p_from date, p_request_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_open boolean := p_enrollment.paused_from is not null and p_enrollment.paused_until is null;
begin
  update delivery.assignments set status = 'cancelled', cancel_request_id = p_request_id, updated_at = now()
  where enrollment_id = p_enrollment.id and status = 'scheduled' and scheduled_date >= p_from;
  if v_open then perform delivery.release_loose(p_enrollment, p_from); end if;
  update delivery.program_enrollments set
    status = case when p_from <= start_date or v_open then 'ended' else status end,
    end_date = case when p_from <= start_date or v_open then end_date else least(end_date, p_from - 1) end,
    previous_end_date = end_date, ended_request_id = p_request_id,
    last_move = null, updated_at = now()
  where id = p_enrollment.id;
end;
$$;

-- Cambia: también deshace recorrer, pausar y reanudar.
create or replace function delivery.undo_program_change(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_ids    uuid[];
  v_row    delivery.program_enrollments;
begin
  v_ids := array(select distinct e.athlete_user_id from delivery.program_enrollments e
    where e.tenant_id = v_tenant and p_request_id in (e.created_request_id, e.ended_request_id, (e.last_move ->> 'request_id')::uuid)
      and e.updated_at > now() - interval '1 day');
  if v_tenant is null or cardinality(v_ids) = 0 then
    raise exception 'Ya no se puede deshacer' using errcode = 'P0002';
  end if;
  perform delivery.lock_athletes(v_tenant, v_ids, array['active']);

  for v_row in select * from delivery.program_enrollments e
      where e.tenant_id = v_tenant and e.last_move ->> 'request_id' = p_request_id::text and e.status = 'active'
      order by e.id loop
    if (v_row.last_move ->> 'at')::timestamptz <= now() - interval '1 day' then
      raise exception 'Ya no se puede deshacer' using errcode = 'P0002';
    end if;
    perform delivery.undo_move(v_row);
  end loop;

  -- Primero se quita lo que se puso; así lo anterior vuelve a caber.
  for v_row in select * from delivery.program_enrollments e
      where e.tenant_id = v_tenant and e.created_request_id = p_request_id and e.status = 'active' loop
    update delivery.assignments set status = 'cancelled', updated_at = now()
    where enrollment_id = v_row.id and status = 'scheduled';
    if v_row.paused_from is not null and v_row.paused_until is null then
      perform delivery.release_loose(v_row, v_row.paused_from);
    end if;
    update delivery.program_enrollments set status = 'ended', updated_at = now() where id = v_row.id;
    perform delivery.emit_program_event('AssignmentCancelled', v_tenant, v_row.athlete_user_id,
      array(select a.id from delivery.assignments a where a.enrollment_id = v_row.id and a.status = 'cancelled'));
  end loop;

  for v_row in select * from delivery.program_enrollments e
      where e.tenant_id = v_tenant and e.ended_request_id = p_request_id and e.created_request_id <> p_request_id loop
    -- Si se recorrió después de cortarlo, sus días ya no son los de antes.
    if v_row.last_move is not null and v_row.status = 'active' then
      raise exception 'Ya no se puede deshacer: el programa se movió después' using errcode = 'PT409';
    end if;
    if v_row.is_main and exists (select 1 from delivery.program_enrollments e
        where e.tenant_id = v_tenant and e.athlete_user_id = v_row.athlete_user_id and e.id <> v_row.id and e.is_main
          and e.status = 'active' and e.start_date <= v_row.previous_end_date and e.end_date >= v_row.start_date) then
      raise exception 'Ya sigue un programa principal en esas fechas' using errcode = 'PT409';
    end if;
    update delivery.program_enrollments set status = 'active', end_date = previous_end_date,
      previous_end_date = null, ended_request_id = null, updated_at = now() where id = v_row.id;
    perform delivery.emit_program_event('WorkoutAssigned', v_tenant, v_row.athlete_user_id,
      array(select a.id from delivery.assignments a where a.enrollment_id = v_row.id and a.cancel_request_id = p_request_id));
    update delivery.assignments set status = 'scheduled', cancel_request_id = null, updated_at = now()
    where enrollment_id = v_row.id and cancel_request_id = p_request_id and status = 'cancelled';
    perform delivery.check_day_limit(v_tenant, array[v_row.athlete_user_id],
      array(select a.scheduled_date from delivery.assignments a where a.enrollment_id = v_row.id and a.status = 'scheduled'));
  end loop;
end;
$$;

-- Cambia: respeta lo recorrido y la fecha final que el coach conservó; no se aplica a uno en pausa sin fecha.
create or replace function delivery.update_followers(
  p_program_id uuid, p_enrollment_ids uuid[], p_from date, p_replace boolean default false
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant  uuid := identity.my_tenant_id();
  v_program training.programs;
  v_plan    jsonb;
  v_row     delivery.program_enrollments;
begin
  if coalesce(cardinality(p_enrollment_ids), 0) not between 1 and 50 or p_replace is null then
    raise exception 'Elige de 1 a 50 atletas' using errcode = '22023';
  end if;
  v_program := training.lock_my_program(p_program_id);
  if (select count(*) from delivery.program_enrollments e where e.id = any (p_enrollment_ids)
        and e.tenant_id = v_tenant and e.program_id = p_program_id and e.status = 'active')
     <> (select count(distinct x) from unnest(p_enrollment_ids) x) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform delivery.lock_athletes(v_tenant, array(select distinct e.athlete_user_id
    from delivery.program_enrollments e where e.id = any (p_enrollment_ids)), array['active']);
  perform delivery.check_date(p_from);
  v_plan := delivery.store_program(v_tenant, p_program_id);

  for v_row in select * from delivery.program_enrollments e where e.id = any (p_enrollment_ids) order by e.id loop
    if v_row.paused_from is not null and v_row.paused_until is null then
      raise exception 'Está en pausa: reanúdalo primero' using errcode = 'PT409';
    end if;
    -- Si se cortó antes porque empieza otro, o el coach fijó el final, lo conserva.
    if v_row.previous_end_date is null and not v_row.is_end_fixed then
      v_row.end_date := greatest(v_row.start_date,
        delivery.plan_day(v_row.anchor_date + cardinality(v_program.phases) * 7 - 1, v_row.gaps));
      if v_row.is_main and exists (select 1 from delivery.program_enrollments e
          where e.tenant_id = v_tenant and e.athlete_user_id = v_row.athlete_user_id and e.id <> v_row.id and e.is_main
            and e.status = 'active' and e.start_date <= v_row.end_date and e.end_date >= v_row.start_date) then
        raise exception 'Ya sigue un programa principal en esas fechas' using errcode = 'PT409';
      end if;
    end if;
    update delivery.program_enrollments set title = v_program.title, phases = v_program.phases,
      end_date = v_row.end_date, synced_at = now(), last_move = null, updated_at = now() where id = v_row.id;
    perform delivery.sync_enrollment(v_row, v_plan, p_from, p_replace);
    insert into delivery.outbox (event_type, tenant_id, payload)
    values ('ProgramUpdated', v_tenant, jsonb_build_object('tenant_id', v_tenant,
      'athlete_user_id', v_row.athlete_user_id, 'enrollment_id', v_row.id));
  end loop;
end;
$$;

-- Cambia: conserva también lo suelto que está escondido por una pausa.
create or replace function delivery.purge_old()
returns void language sql security definer set search_path = '' as $$
  delete from delivery.assignments a where a.status = 'cancelled' and a.updated_at < now() - interval '30 days'
    and not exists (select 1 from delivery.program_enrollments e
                    where e.id = a.enrollment_id and e.status = 'active' and e.end_date >= current_date - 1)
    and not exists (select 1 from delivery.program_enrollments e where e.athlete_user_id = a.athlete_user_id
                    and e.pause_request_id = a.cancel_request_id and e.status = 'active');
  delete from delivery.snapshots s where s.last_used_at < now() - interval '30 days'
    and not exists (select 1 from delivery.assignments a where a.snapshot_id = s.id)
    and not exists (select 1 from delivery.assignments a
                    where a.previous_snapshot_ids <> '{}' and a.previous_snapshot_ids @> array[s.id]);
$$;

revoke all on function
  delivery.plan_day(date, jsonb), delivery.lock_enrollments(uuid, uuid[]), delivery.check_main(uuid),
  delivery.move_enrollment(delivery.program_enrollments, date, integer, text, boolean, uuid, uuid),
  delivery.move_note(delivery.program_enrollments, uuid, text, date, integer),
  delivery.undo_move(delivery.program_enrollments), delivery.release_loose(delivery.program_enrollments, date),
  delivery.move_program(uuid, uuid[], date, integer, text, boolean),
  delivery.pause_program(uuid, uuid[], date, date, text, boolean),
  delivery.resume_program(uuid, uuid[], date, text), delivery.set_program_goal(uuid[], text, date),
  delivery.program_want(delivery.program_enrollments, jsonb, date),
  delivery.close_enrollment(delivery.program_enrollments, date, uuid), delivery.undo_program_change(uuid),
  delivery.update_followers(uuid, uuid[], date, boolean), delivery.purge_old()
from public, anon, authenticated, service_role;
grant execute on function
  delivery.move_program(uuid, uuid[], date, integer, text, boolean),
  delivery.pause_program(uuid, uuid[], date, date, text, boolean),
  delivery.resume_program(uuid, uuid[], date, text), delivery.set_program_goal(uuid[], text, date),
  delivery.undo_program_change(uuid), delivery.update_followers(uuid, uuid[], date, boolean)
to authenticated;
