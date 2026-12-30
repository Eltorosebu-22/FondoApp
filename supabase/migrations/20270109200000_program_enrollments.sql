-- Asignar un programa a uno o varios atletas (ADR-078). Parte 3b.
--
-- El atleta recibe copias, igual que con una rutina suelta. Editar el programa no le cambia
-- nada hasta que el coach decide aplicarlo. Un programa principal a la vez y hasta 2 complementos.
-- Repetible: se puede correr más de una vez.

create table if not exists delivery.program_enrollments (
  id                 uuid        primary key,
  tenant_id          uuid        not null,
  athlete_user_id    uuid        not null,
  program_id         uuid        not null,
  title              text        not null,
  phases             text[]      not null,
  is_main            boolean     not null,
  anchor_date        date        not null,
  start_date         date        not null,
  end_date           date        not null,
  status             text        not null default 'active' check (status in ('active', 'ended')),
  synced_at          timestamptz not null default now(),
  created_request_id uuid        not null,
  ended_request_id   uuid,
  previous_end_date  date,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (anchor_date <= start_date and start_date <= end_date)
);
comment on table delivery.program_enrollments is 'Qué programa sigue cada atleta. title y phases son copia.';
comment on column delivery.program_enrollments.anchor_date is 'Día 1 de la semana 1. Suele ser lunes, salvo que el coach empiece a contar otro día.';
comment on column delivery.program_enrollments.start_date is 'Desde qué día se pusieron rutinas. Lo anterior no se puso.';
comment on column delivery.program_enrollments.synced_at is 'Si el programa cambió después, el coach puede aplicar los cambios.';
comment on column delivery.program_enrollments.previous_end_date is 'Cuándo terminaba, si se cortó antes. Sirve para deshacer.';
create index if not exists program_enrollments_athlete_idx
  on delivery.program_enrollments (tenant_id, athlete_user_id, end_date) where status = 'active';
create index if not exists program_enrollments_user_idx on delivery.program_enrollments (athlete_user_id);
create index if not exists program_enrollments_program_idx
  on delivery.program_enrollments (tenant_id, program_id) where status = 'active';
create index if not exists program_enrollments_created_idx on delivery.program_enrollments (created_request_id);
create index if not exists program_enrollments_ended_idx
  on delivery.program_enrollments (ended_request_id) where ended_request_id is not null;

alter table delivery.assignments
  add column if not exists enrollment_id     uuid references delivery.program_enrollments (id) on delete set null,
  add column if not exists program_day_id    uuid,
  add column if not exists program_week      smallint,
  add column if not exists planned_date      date,
  add column if not exists cancel_request_id uuid;
alter table delivery.assignments
  add column if not exists is_adjusted boolean generated always as
    (is_custom or (planned_date is not null and scheduled_date <> planned_date)) stored;
comment on column delivery.assignments.planned_date is 'El día que marca el programa. Null si la rutina va suelta.';
comment on column delivery.assignments.is_adjusted is 'El coach la cambió o la movió para este atleta.';
create unique index if not exists assignments_program_day_idx
  on delivery.assignments (enrollment_id, program_day_id) where enrollment_id is not null;
create index if not exists assignments_cancel_request_idx
  on delivery.assignments (cancel_request_id) where cancel_request_id is not null;

alter table delivery.program_enrollments enable row level security;
revoke all on delivery.program_enrollments from public, anon, authenticated, service_role;
grant select on delivery.program_enrollments to authenticated;

-- Lo mismo que las rutinas asignadas: el atleta solo si está activo; el coach, los suyos.
drop policy if exists program_enrollments_select on delivery.program_enrollments;
create policy program_enrollments_select on delivery.program_enrollments
  for select to authenticated using (
    (athlete_user_id = (select auth.uid()) and tenant_id in (
      select a.tenant_id from delivery.athlete_access a
      where a.athlete_user_id = (select auth.uid()) and a.status = 'active'))
    or (tenant_id, athlete_user_id) in (
      select a.tenant_id, a.athlete_user_id from delivery.athlete_access a
      join delivery.coaches c on c.tenant_id = a.tenant_id
      where c.coach_user_id = (select auth.uid()) and a.status <> 'ended'));


-- =============================================================================
-- Funciones internas
-- =============================================================================

-- Las rutinas de un programa, para copiarlas. La pide `delivery`; nadie más.
create or replace function training.program_plan(p_tenant uuid, p_program_id uuid)
returns table (day_id uuid, week_no smallint, weekday smallint, workout_id uuid, version integer, data jsonb)
language sql stable security definer set search_path = '' as $$
  select d.id, d.week_no, d.weekday, coalesce(d.source_workout_id, d.id), d.version, d.data
  from training.program_days d
  where d.program_id = p_program_id and d.tenant_id = p_tenant and d.removed_at is null;
$$;

-- Tope técnico: cuántas por día lo decide el coach. Desde 4 la pantalla avisa (ADR-078).
create or replace function delivery.check_day_limit(p_tenant uuid, p_athletes uuid[], p_dates date[])
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (
    select 1 from delivery.assignments a
    where a.tenant_id = p_tenant and a.athlete_user_id = any (p_athletes) and a.status <> 'cancelled'
      and a.scheduled_date = any (p_dates)
    group by a.athlete_user_id, a.scheduled_date having count(*) > 6
  ) then
    raise exception 'Máximo 6 rutinas por día para un atleta' using errcode = '54000';
  end if;
end;
$$;

-- Guarda una sola vez las copias del programa; así asignar a 30 atletas cuesta casi lo mismo que a 1.
create or replace function delivery.store_program(p_tenant uuid, p_program_id uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'day_id', p.day_id, 'week', p.week_no, 'offset', (p.week_no - 1) * 7 + p.weekday - 1,
    'workout_id', p.workout_id, 'version', p.version, 'snapshot_id', delivery.store_snapshot(p_tenant, p.data),
    'title', p.data ->> 'title', 'discipline', p.data ->> 'discipline_code', 'minutes', p.data -> 'est_duration_min')), '[]'::jsonb)
  from training.program_plan(p_tenant, p_program_id) p;
$$;

-- Lo que le toca al atleta desde un día, con su fecha.
create or replace function delivery.program_want(p_enrollment delivery.program_enrollments, p_plan jsonb, p_from date)
returns table (day_id uuid, week smallint, day date, workout_id uuid, version integer, snapshot_id uuid,
  title text, discipline text, minutes smallint)
language sql immutable set search_path = '' as $$
  select x.day_id, x.week, p_enrollment.anchor_date + x."offset", x.workout_id, x.version, x.snapshot_id,
    x.title, x.discipline, x.minutes
  from jsonb_to_recordset(p_plan) x (day_id uuid, week smallint, "offset" integer, workout_id uuid, version integer,
    snapshot_id uuid, title text, discipline text, minutes smallint)
  where p_enrollment.anchor_date + x."offset" between greatest(p_from, p_enrollment.start_date) and p_enrollment.end_date;
$$;

-- Deja el calendario del atleta como dice el programa, desde un día. Lo empezado, lo terminado
-- y lo pasado no se toca. Lo que el coach ajustó, movió o quitó solo cambia con p_replace.
create or replace function delivery.sync_enrollment(
  p_enrollment delivery.program_enrollments, p_plan jsonb, p_from date, p_replace boolean
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update delivery.assignments a set status = 'cancelled', updated_at = now()
  where a.enrollment_id = p_enrollment.id and a.status = 'scheduled' and a.scheduled_date >= p_from
    and (p_replace or not a.is_adjusted)
    and not exists (select 1 from delivery.program_want(p_enrollment, p_plan, p_from) w where w.day_id = a.program_day_id);

  update delivery.assignments a set
    status = 'scheduled', cancel_request_id = null, is_custom = false, scheduled_date = w.day, planned_date = w.day,
    program_week = w.week, workout_id = w.workout_id, workout_version = w.version, title = w.title,
    discipline_code = w.discipline, est_duration_min = w.minutes, snapshot_id = w.snapshot_id,
    previous_snapshot_ids = case when a.snapshot_id = w.snapshot_id then a.previous_snapshot_ids
      else (array_remove(a.snapshot_id || a.previous_snapshot_ids, w.snapshot_id))[1:10] end,
    updated_at = now()
  from delivery.program_want(p_enrollment, p_plan, p_from) w
  where a.enrollment_id = p_enrollment.id and a.program_day_id = w.day_id and a.scheduled_date >= p_from
    and ((a.status = 'scheduled' and (p_replace or not a.is_adjusted)) or (a.status = 'cancelled' and p_replace))
    and (a.status, a.snapshot_id, a.scheduled_date, a.planned_date, a.program_week, a.is_custom)
      is distinct from ('scheduled', w.snapshot_id, w.day, w.day, w.week, false);

  insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id,
    title, discipline_code, est_duration_min, scheduled_date, planned_date, enrollment_id, program_day_id, program_week)
  select gen_random_uuid(), p_enrollment.tenant_id, p_enrollment.athlete_user_id, w.workout_id, w.version, w.snapshot_id,
    w.title, w.discipline, w.minutes, w.day, w.day, p_enrollment.id, w.day_id, w.week
  from delivery.program_want(p_enrollment, p_plan, p_from) w
  where not exists (select 1 from delivery.assignments a
    where a.enrollment_id = p_enrollment.id and a.program_day_id = w.day_id);

  perform delivery.check_day_limit(p_enrollment.tenant_id, array[p_enrollment.athlete_user_id],
    array(select w.day from delivery.program_want(p_enrollment, p_plan, p_from) w));
end;
$$;

-- Corta un programa desde un día: quita lo programado y conserva lo hecho.
create or replace function delivery.close_enrollment(
  p_enrollment delivery.program_enrollments, p_from date, p_request_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update delivery.assignments set status = 'cancelled', cancel_request_id = p_request_id, updated_at = now()
  where enrollment_id = p_enrollment.id and status = 'scheduled' and scheduled_date >= p_from;
  update delivery.program_enrollments set
    status = case when p_from <= start_date then 'ended' else status end,
    end_date = case when p_from <= start_date then end_date else least(end_date, p_from - 1) end,
    previous_end_date = end_date, ended_request_id = p_request_id, updated_at = now()
  where id = p_enrollment.id;
end;
$$;

-- Bloquea a los atletas en orden, como el calendario. Falla si alguno no es suyo o no está activo.
create or replace function delivery.lock_athletes(p_tenant uuid, p_athletes uuid[], p_statuses text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform 1 from delivery.athlete_access a
  where a.tenant_id = p_tenant and a.athlete_user_id = any (p_athletes)
  order by a.athlete_user_id for update;
  if exists (select 1 from unnest(p_athletes) x (id) where not exists (
      select 1 from delivery.athlete_access a
      where a.tenant_id = p_tenant and a.athlete_user_id = x.id and a.status = any (p_statuses))) then
    raise exception 'No es tu atleta activo' using errcode = '42501';
  end if;
end;
$$;

-- Un aviso por atleta, con la misma forma que usa el calendario.
create or replace function delivery.emit_program_event(p_type text, p_tenant uuid, p_athlete uuid, p_ids uuid[])
returns void language sql security definer set search_path = '' as $$
  insert into delivery.outbox (event_type, tenant_id, payload)
  select p_type, p_tenant, jsonb_build_object('tenant_id', p_tenant, 'athlete_user_id', p_athlete,
    'assignment_ids', to_jsonb(p_ids), 'first_date', min(a.scheduled_date), 'last_date', max(a.scheduled_date))
  from delivery.assignments a where a.id = any (p_ids) having count(*) > 0;
$$;


-- =============================================================================
-- RPC del coach
-- =============================================================================

-- Lo que Ana ve antes de confirmar: días ya ocupados, días cargados y si ya sigue un programa.
-- Con los permisos de quien llama: solo cuenta lo que ya puede ver.
create or replace function delivery.preview_program(
  p_athletes uuid[], p_dates date[], p_start date, p_end date, p_replace boolean default false
)
returns table (athlete_user_id uuid, busy_days integer, crowded jsonb, main_id uuid, main_title text, main_end date, addons integer)
language sql stable security invoker set search_path = '' as $$
  with mains as (
    select e.* from delivery.program_enrollments e
    where e.athlete_user_id = any (p_athletes[1:50]) and e.tenant_id in (select c.tenant_id from delivery.coaches c where c.coach_user_id = (select auth.uid()))
      and e.status = 'active' and e.start_date <= p_end and e.end_date >= p_start
  ), wanted as (
    select d as day, count(*)::integer as n from unnest(p_dates[1:1100]) d group by d
  ), busy as (
    select a.athlete_user_id as id, a.scheduled_date as day, count(*)::integer as n from delivery.assignments a
    where a.athlete_user_id = any (p_athletes[1:50]) and a.tenant_id in (select c.tenant_id from delivery.coaches c where c.coach_user_id = (select auth.uid()))
      and a.status <> 'cancelled' and a.scheduled_date in (select w.day from wanted w)
      and not (p_replace and a.status = 'scheduled' and a.enrollment_id in (select m.id from mains m where m.is_main))
    group by 1, 2
  )
  select x.id,
    (select count(*)::integer from busy b where b.id = x.id),
    (select coalesce(jsonb_agg(jsonb_build_object('date', w.day, 'total', w.n + coalesce(b.n, 0)) order by w.day), '[]'::jsonb)
     from wanted w left join busy b on b.day = w.day and b.id = x.id where w.n + coalesce(b.n, 0) > 3),
    m.id, m.title, m.end_date,
    (select count(*)::integer from mains c where c.athlete_user_id = x.id and not c.is_main)
  from unnest(p_athletes[1:50]) x (id)
  left join lateral (select * from mains c where c.athlete_user_id = x.id and c.is_main order by c.start_date limit 1) m on true;
$$;

-- p_athletes: [{"id":…,"athlete_user_id":…,"as":"main"|"replace"|"addon"}], de 1 a 50.
--   main     principal; si ya sigue uno en esas fechas, no se asigna y se avisa
--   replace  principal; el que tenía se corta el día en que empieza este
--   addon    complemento, hasta 2 a la vez
-- p_anchor es el día 1 de la semana 1; p_start, desde cuándo se ponen rutinas.
create or replace function delivery.assign_program(
  p_request_id uuid, p_program_id uuid, p_athletes jsonb, p_anchor date, p_start date
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant  uuid := identity.my_tenant_id();
  v_program training.programs;
  v_ids     uuid[];
  v_end     date;
  v_plan    jsonb;
  v_item    jsonb;
  v_as      text;
  v_old     delivery.program_enrollments;
  v_new     delivery.program_enrollments;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_request_id is null or p_anchor is null or p_start is null or jsonb_typeof(p_athletes) is distinct from 'array'
     or jsonb_array_length(p_athletes) not between 1 and 50 then
    raise exception 'Elige de 1 a 50 atletas' using errcode = '22023';
  end if;
  v_ids := array(select distinct (x ->> 'athlete_user_id')::uuid from jsonb_array_elements(p_athletes) x);
  if cardinality(v_ids) <> jsonb_array_length(p_athletes) or exists (
      select 1 from jsonb_array_elements(p_athletes) x where x ->> 'id' is null or x ->> 'athlete_user_id' is null
        or coalesce(x ->> 'as', '') not in ('main', 'replace', 'addon')) then
    raise exception 'Cambios inválidos' using errcode = '22023';
  end if;
  v_program := training.lock_my_program(p_program_id);
  perform delivery.lock_athletes(v_tenant, v_ids, array['active']);
  if exists (select 1 from delivery.program_enrollments
      where created_request_id = p_request_id and tenant_id = v_tenant) then return; end if;  -- reintento

  v_end := p_anchor + cardinality(v_program.phases) * 7 - 1;
  if p_start not between p_anchor and v_end then
    raise exception 'Fecha inválida' using errcode = '22023';
  end if;
  perform delivery.check_date(p_start), delivery.check_date(v_end);
  v_plan := delivery.store_program(v_tenant, p_program_id);
  if not exists (select 1 from jsonb_array_elements(v_plan) x where p_anchor + (x ->> 'offset')::integer >= p_start) then
    raise exception 'El programa no tiene rutinas desde ese día' using errcode = '22023';
  end if;

  for v_item in select x from jsonb_array_elements(p_athletes) x loop
    v_as := v_item ->> 'as';
    if v_as = 'addon' then
      if (select count(*) from delivery.program_enrollments e
          where e.tenant_id = v_tenant and e.athlete_user_id = (v_item ->> 'athlete_user_id')::uuid and e.status = 'active'
            and not e.is_main and e.start_date <= v_end and e.end_date >= p_start) >= 2 then
        raise exception 'Máximo 2 complementos a la vez' using errcode = '54000';
      end if;
    else
      for v_old in select * from delivery.program_enrollments e
          where e.tenant_id = v_tenant and e.athlete_user_id = (v_item ->> 'athlete_user_id')::uuid and e.status = 'active'
            and e.is_main and e.start_date <= v_end and e.end_date >= p_start loop
        if v_as = 'main' then
          raise exception 'Ya sigue un programa principal en esas fechas' using errcode = 'PT409';
        end if;
        perform delivery.close_enrollment(v_old, p_start, p_request_id);
      end loop;
    end if;

    insert into delivery.program_enrollments (id, tenant_id, athlete_user_id, program_id, title, phases, is_main,
      anchor_date, start_date, end_date, created_request_id)
    values ((v_item ->> 'id')::uuid, v_tenant, (v_item ->> 'athlete_user_id')::uuid, p_program_id, v_program.title,
      v_program.phases, v_as <> 'addon', p_anchor, p_start, v_end, p_request_id)
    returning * into v_new;
    perform delivery.sync_enrollment(v_new, v_plan, p_start, false);
    perform delivery.emit_program_event('WorkoutAssigned', v_tenant, v_new.athlete_user_id,
      array(select a.id from delivery.assignments a where a.enrollment_id = v_new.id));
  end loop;
end;
$$;

-- Quita el programa desde un día. Lo hecho y lo empezado se conserva. Se puede deshacer un día.
create or replace function delivery.end_program(p_request_id uuid, p_enrollment_ids uuid[], p_from date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_row    delivery.program_enrollments;
  v_athletes uuid[];
begin
  if p_request_id is null or coalesce(cardinality(p_enrollment_ids), 0) not between 1 and 50 then
    raise exception 'Elige de 1 a 50 atletas' using errcode = '22023';
  end if;
  v_athletes := array(select distinct e.athlete_user_id from delivery.program_enrollments e
    where e.id = any (p_enrollment_ids) and e.tenant_id = v_tenant);
  perform delivery.lock_athletes(v_tenant, v_athletes, array['active', 'frozen']);
  if (select count(*) from delivery.program_enrollments e where e.id = any (p_enrollment_ids) and e.tenant_id = v_tenant)
     <> (select count(distinct x) from unnest(p_enrollment_ids) x) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform delivery.check_date(p_from);
  for v_row in select * from delivery.program_enrollments e
      where e.id = any (p_enrollment_ids) and e.status = 'active' and e.end_date >= p_from
        and e.ended_request_id is distinct from p_request_id loop
    perform delivery.close_enrollment(v_row, p_from, p_request_id);
    perform delivery.emit_program_event('AssignmentCancelled', v_tenant, v_row.athlete_user_id,
      array(select a.id from delivery.assignments a where a.enrollment_id = v_row.id and a.cancel_request_id = p_request_id));
  end loop;
end;
$$;

-- Deshace assign_program o end_program, hasta un día después.
create or replace function delivery.undo_program_change(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_ids    uuid[];
  v_row    delivery.program_enrollments;
begin
  v_ids := array(select distinct e.athlete_user_id from delivery.program_enrollments e
    where e.tenant_id = v_tenant and p_request_id in (e.created_request_id, e.ended_request_id)
      and e.updated_at > now() - interval '1 day');
  if v_tenant is null or cardinality(v_ids) = 0 then
    raise exception 'Ya no se puede deshacer' using errcode = 'P0002';
  end if;
  perform delivery.lock_athletes(v_tenant, v_ids, array['active']);

  -- Primero se quita lo que se puso; así lo anterior vuelve a caber.
  for v_row in select * from delivery.program_enrollments e
      where e.tenant_id = v_tenant and e.created_request_id = p_request_id and e.status = 'active' loop
    update delivery.assignments set status = 'cancelled', updated_at = now()
    where enrollment_id = v_row.id and status = 'scheduled';
    update delivery.program_enrollments set status = 'ended', updated_at = now() where id = v_row.id;
    perform delivery.emit_program_event('AssignmentCancelled', v_tenant, v_row.athlete_user_id,
      array(select a.id from delivery.assignments a where a.enrollment_id = v_row.id and a.status = 'cancelled'));
  end loop;

  for v_row in select * from delivery.program_enrollments e
      where e.tenant_id = v_tenant and e.ended_request_id = p_request_id and e.created_request_id <> p_request_id loop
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

-- El programa cambió y el coach decide a quién le llega. Repetirlo no cambia nada más.
-- p_replace: también lo que ajustó, movió o quitó para ese atleta.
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
    -- Si se cortó antes porque empieza otro, conserva su final.
    if v_row.previous_end_date is null then
      v_row.end_date := greatest(v_row.anchor_date + cardinality(v_program.phases) * 7 - 1, v_row.start_date);
      if v_row.is_main and exists (select 1 from delivery.program_enrollments e
          where e.tenant_id = v_tenant and e.athlete_user_id = v_row.athlete_user_id and e.id <> v_row.id and e.is_main
            and e.status = 'active' and e.start_date <= v_row.end_date and e.end_date >= v_row.start_date) then
        raise exception 'Ya sigue un programa principal en esas fechas' using errcode = 'PT409';
      end if;
    end if;
    update delivery.program_enrollments set title = v_program.title, phases = v_program.phases,
      end_date = v_row.end_date, synced_at = now(), updated_at = now() where id = v_row.id;
    perform delivery.sync_enrollment(v_row, v_plan, p_from, p_replace);
    insert into delivery.outbox (event_type, tenant_id, payload)
    values ('ProgramUpdated', v_tenant, jsonb_build_object('tenant_id', v_tenant,
      'athlete_user_id', v_row.athlete_user_id, 'enrollment_id', v_row.id));
  end loop;
end;
$$;


-- =============================================================================
-- Funciones que ya existían: solo cambia lo indicado
-- =============================================================================

-- Cambia el tope: de 3 a 6 rutinas por día.
create or replace function delivery.apply_calendar_changes(p_changes jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant   uuid := identity.my_tenant_id();
  v_change   jsonb;
  v_op       text;
  v_id       uuid;
  v_athlete  uuid;
  v_date     date;
  v_athletes uuid[];
  v_row      delivery.assignments;
  v_src      delivery.assignments;
  v_snap     record;
  v_cache    jsonb := '{}'::jsonb;
  v_key      text;
  v_log      jsonb := '[]'::jsonb;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if jsonb_typeof(p_changes) is distinct from 'array' then
    raise exception 'Cambios inválidos' using errcode = '22023';
  end if;
  if jsonb_array_length(p_changes) not between 1 and 500 then
    raise exception 'Se aceptan de 1 a 500 cambios' using errcode = '22023';
  end if;

  -- Bloquea a los atletas en orden: dos envíos a la vez se forman, no se atoran.
  v_athletes := array(
    select (c ->> 'athlete_user_id')::uuid from jsonb_array_elements(p_changes) c where c ? 'athlete_user_id'
    union
    select a.athlete_user_id from delivery.assignments a
    where a.tenant_id = v_tenant and a.id in (
      select (c ->> 'id')::uuid from jsonb_array_elements(p_changes) c));
  perform 1 from delivery.athlete_access a
  where a.tenant_id = v_tenant and a.athlete_user_id = any (v_athletes)
  order by a.athlete_user_id for update;

  for v_change in select c from jsonb_array_elements(p_changes) c loop
    v_op := v_change ->> 'op';
    v_id := (v_change ->> 'id')::uuid;
    if v_id is null or v_op is null or v_op not in ('add', 'copy', 'move', 'cancel') then
      raise exception 'Cambios inválidos' using errcode = '22023';
    end if;
    select * into v_row from delivery.assignments where id = v_id for update;

    if v_op in ('add', 'copy') then
      if v_row.id is not null then
        if v_row.tenant_id = v_tenant then continue; end if;
        raise exception 'Id inválido' using errcode = '22023';
      end if;
      v_athlete := (v_change ->> 'athlete_user_id')::uuid;
      v_date := (v_change ->> 'date')::date;
      perform delivery.check_date(v_date);
      if not exists (select 1 from delivery.athlete_access a
          where a.tenant_id = v_tenant and a.athlete_user_id = v_athlete and a.status = 'active') then
        raise exception 'No es tu atleta activo' using errcode = '42501';
      end if;

      if v_op = 'add' then
        v_key := v_change ->> 'workout_id';
        if v_key is null then
          raise exception 'Cambios inválidos' using errcode = '22023';
        end if;
        if not v_cache ? v_key then
          select * into v_snap from training.workout_snapshot(v_tenant, v_key::uuid);
          v_cache := v_cache || jsonb_build_object(v_key, jsonb_build_object(
            'id', delivery.store_snapshot(v_tenant, v_snap.data), 'version', v_snap.version,
            'title', v_snap.data -> 'title', 'discipline', v_snap.data -> 'discipline_code',
            'minutes', v_snap.data -> 'est_duration_min'));
        end if;
        insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version,
          snapshot_id, title, discipline_code, est_duration_min, scheduled_date)
        values (v_id, v_tenant, v_athlete, v_key::uuid, (v_cache #>> array[v_key, 'version'])::integer,
          (v_cache #>> array[v_key, 'id'])::uuid, v_cache #>> array[v_key, 'title'],
          v_cache #>> array[v_key, 'discipline'], (v_cache #>> array[v_key, 'minutes'])::smallint, v_date);
      else
        select s.* into v_src from delivery.assignments s
        join delivery.athlete_access a on a.tenant_id = s.tenant_id and a.athlete_user_id = s.athlete_user_id
        where s.id = (v_change ->> 'from_assignment_id')::uuid and s.tenant_id = v_tenant
          and s.status <> 'cancelled' and a.status <> 'ended';
        if not found then
          raise exception 'La rutina asignada no existe' using errcode = 'P0002';
        end if;
        insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version,
          snapshot_id, is_custom, title, discipline_code, est_duration_min, scheduled_date)
        values (v_id, v_tenant, v_athlete, v_src.workout_id, v_src.workout_version, v_src.snapshot_id,
          v_src.is_custom, v_src.title, v_src.discipline_code, v_src.est_duration_min, v_date);
      end if;
      v_log := v_log || jsonb_build_object('type', 'WorkoutAssigned', 'athlete', v_athlete, 'id', v_id, 'date', v_date);

    else
      if v_row.id is null or v_row.tenant_id <> v_tenant or not exists (
          select 1 from delivery.athlete_access a where a.tenant_id = v_tenant
            and a.athlete_user_id = v_row.athlete_user_id
            and (a.status = 'active' or (a.status = 'frozen' and v_op = 'cancel'))) then
        raise exception 'No autorizado' using errcode = '42501';
      end if;
      if v_op = 'cancel' and v_row.status = 'cancelled' then continue; end if;  -- reintento
      if v_row.status <> 'scheduled' then
        raise exception 'Esa rutina ya se empezó o se quitó' using errcode = '22023';
      end if;
      if v_op = 'move' then
        v_date := (v_change ->> 'date')::date;
        if v_date = v_row.scheduled_date then continue; end if;
        perform delivery.check_date(v_date);
      end if;
      -- Lo que ya pasó es historial: el atleta la puede hacer otro día, pero no se mueve ni se quita.
      if v_row.scheduled_date < (now() at time zone 'UTC')::date - 1 then
        raise exception 'Ese día ya pasó' using errcode = '22023';
      end if;
      if v_op = 'move' then
        update delivery.assignments set scheduled_date = v_date, updated_at = now() where id = v_id;
        v_log := v_log || jsonb_build_object('type', 'AssignmentRescheduled', 'athlete', v_row.athlete_user_id, 'id', v_id, 'date', v_date);
      else
        update delivery.assignments set status = 'cancelled', updated_at = now() where id = v_id;
        v_log := v_log || jsonb_build_object('type', 'AssignmentCancelled', 'athlete', v_row.athlete_user_id, 'id', v_id, 'date', v_row.scheduled_date);
      end if;
    end if;
  end loop;

  perform delivery.check_day_limit(v_tenant, v_athletes,
    array(select (l ->> 'date')::date from jsonb_array_elements(v_log) l));

  -- Un evento por atleta y tipo, para no mandarle un correo por cada fecha.
  insert into delivery.outbox (event_type, tenant_id, payload)
  select l ->> 'type', v_tenant, jsonb_build_object('tenant_id', v_tenant, 'athlete_user_id', l ->> 'athlete',
    'assignment_ids', jsonb_agg(l -> 'id'), 'first_date', min(l ->> 'date'), 'last_date', max(l ->> 'date'))
  from jsonb_array_elements(v_log) l group by l ->> 'type', l ->> 'athlete';
end;
$$;

-- Cambia el tope: de 3 a 6 rutinas por día.
create or replace function training.apply_program_changes(
  p_program_id uuid, p_expected_version integer, p_request_id uuid, p_changes jsonb
)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_row     training.programs := training.lock_my_program(p_program_id);
  v_day     training.program_days;
  v_src     training.program_days;
  v_change  jsonb;
  v_op      text;
  v_week    integer;
  v_weekday integer;
  v_from    integer;
  v_id      uuid;
  v_weeks   integer;
  v_next    integer;
begin
  if p_request_id is null or jsonb_typeof(p_changes) is distinct from 'array'
     or jsonb_array_length(p_changes) not between 1 and 200 then
    raise exception 'Se aceptan de 1 a 200 cambios' using errcode = '22023';
  end if;
  if v_row.last_request_id = p_request_id then return v_row.version; end if;  -- reintento
  if p_expected_version is distinct from v_row.version then
    raise exception 'El programa cambió en otro dispositivo' using errcode = 'PT409';
  end if;

  for v_change in select c from jsonb_array_elements(p_changes) c loop
    v_op := v_change ->> 'op';
    v_week := (v_change ->> 'week')::integer;
    v_weekday := (v_change ->> 'weekday')::integer;
    v_id := (v_change ->> 'id')::uuid;
    v_weeks := cardinality(v_row.phases);

    if v_op = 'rename' then
      v_row.title := btrim(coalesce(v_change ->> 'title', v_row.title));
      if v_change ? 'objective' then v_row.objective := nullif(btrim(v_change ->> 'objective'), ''); end if;
      continue;
    end if;

    if v_op = 'insert_week' then
      v_from := (v_change ->> 'from')::integer;
      if v_week is null or v_week not between 1 and v_weeks + 1 or v_weeks >= 24
         or (v_from is not null and v_from not between 1 and v_weeks) then
        raise exception 'Un programa tiene de 1 a 24 semanas' using errcode = '22023';
      end if;
      update training.program_days set week_no = week_no + 1
      where program_id = p_program_id and week_no >= v_week and removed_at is null;
      if v_from is not null then
        insert into training.program_days (id, program_id, tenant_id, week_no, weekday, position, source_workout_id, data, is_custom)
        select gen_random_uuid(), program_id, tenant_id, v_week, weekday, position, source_workout_id, data, is_custom
        from training.program_days
        where program_id = p_program_id and removed_at is null
          and week_no = v_from + (v_from >= v_week)::integer;
      end if;
      v_row.phases := v_row.phases[1:v_week - 1]
        || array[case when v_from is null then '' else v_row.phases[v_from] end]
        || v_row.phases[v_week:];
      continue;
    end if;

    -- Todo lo demás es en una semana que existe, salvo quitar un día.
    if v_op is distinct from 'remove' and (v_week is null or v_week not between 1 and v_weeks) then
      raise exception 'Esa semana no existe' using errcode = '22023';
    end if;

    if v_op = 'phase' then
      if not coalesce(training.valid_text(v_change -> 'phase', 30), false) then
        raise exception 'Fase inválida' using errcode = '22023';
      end if;
      v_row.phases[v_week] := btrim(v_change ->> 'phase');
    elsif v_op = 'remove_week' then
      if v_weeks = 1 then
        raise exception 'Un programa tiene de 1 a 24 semanas' using errcode = '22023';
      end if;
      update training.program_days set removed_at = now()
      where program_id = p_program_id and week_no = v_week and removed_at is null;
      update training.program_days set week_no = week_no - 1
      where program_id = p_program_id and week_no > v_week and removed_at is null;
      v_row.phases := v_row.phases[1:v_week - 1] || v_row.phases[v_week + 1:];
    elsif v_op in ('add', 'copy', 'move', 'remove', 'restore') then
      if v_id is null or (v_op <> 'remove' and (v_weekday is null or v_weekday not between 1 and 7)) then
        raise exception 'Cambios inválidos' using errcode = '22023';
      end if;
      select * into v_day from training.program_days where id = v_id;
      select coalesce(max(position), 0) + 1 into v_next from training.program_days
      where program_id = p_program_id and week_no = v_week and weekday = v_weekday and removed_at is null;

      if v_op in ('add', 'copy') then
        if v_day.id is not null then
          raise exception 'Id inválido' using errcode = '22023';
        end if;
        if v_op = 'add' then
          insert into training.program_days (id, program_id, tenant_id, week_no, weekday, position, source_workout_id, data)
          select v_id, p_program_id, v_row.tenant_id, v_week, v_weekday, v_next, (v_change ->> 'workout_id')::uuid, s.data
          from training.workout_snapshot(v_row.tenant_id, (v_change ->> 'workout_id')::uuid) s;
        else
          select * into v_src from training.program_days
          where id = (v_change ->> 'from_id')::uuid and program_id = p_program_id and removed_at is null;
          if not found then
            raise exception 'Ese día ya no existe' using errcode = 'P0002';
          end if;
          insert into training.program_days (id, program_id, tenant_id, week_no, weekday, position, source_workout_id, data, is_custom)
          values (v_id, p_program_id, v_row.tenant_id, v_week, v_weekday, v_next, v_src.source_workout_id, v_src.data, v_src.is_custom);
        end if;
      else
        if v_day.program_id is distinct from p_program_id or (v_op = 'restore') <> (v_day.removed_at is not null) then
          raise exception 'Ese día ya no existe' using errcode = 'P0002';
        end if;
        if v_op = 'remove' then
          update training.program_days set removed_at = now() where id = v_id;
        else
          update training.program_days set week_no = v_week, weekday = v_weekday, position = v_next, removed_at = null
          where id = v_id;
        end if;
      end if;
    else
      raise exception 'Cambios inválidos' using errcode = '22023';
    end if;
  end loop;

  -- El mismo tope que el calendario: así todo programa se puede asignar.
  if exists (select 1 from training.program_days where program_id = p_program_id and removed_at is null
      group by week_no, weekday having count(*) > 6) then
    raise exception 'Máximo 6 rutinas por día' using errcode = '54000';
  end if;

  update training.programs set title = v_row.title, objective = v_row.objective, phases = v_row.phases,
    version = version + 1, last_request_id = p_request_id, updated_at = now()
  where id = p_program_id;
  return v_row.version + 1;
end;
$$;

-- Al terminar la relación también se borra qué programas seguía.
create or replace function delivery.on_relationship_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_athlete uuid := (p_payload ->> 'athlete_user_id')::uuid;
begin
  insert into delivery.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;

  insert into delivery.athlete_access as a (tenant_id, athlete_user_id, status, version)
  values (p_tenant_id, v_athlete, p_payload ->> 'status', (p_payload ->> 'version')::integer)
  on conflict (tenant_id, athlete_user_id) do update set
    status = excluded.status, version = excluded.version, updated_at = now()
  where a.version < excluded.version;
  if not found then return; end if;  -- evento viejo que llegó tarde

  if p_payload ->> 'status' = 'ended' then
    delete from delivery.assignments where tenant_id = p_tenant_id and athlete_user_id = v_athlete;
    delete from delivery.program_enrollments where tenant_id = p_tenant_id and athlete_user_id = v_athlete;
    update delivery.workout_logs set shared = false, updated_at = now()
    where tenant_id = p_tenant_id and athlete_user_id = v_athlete and shared;
  end if;
end;
$$;

-- Conserva lo que el coach quitó de un programa que sigue vivo: así "aplicar cambios" no lo regresa.
create or replace function delivery.purge_old()
returns void language sql security definer set search_path = '' as $$
  delete from delivery.assignments a where a.status = 'cancelled' and a.updated_at < now() - interval '30 days'
    and not exists (select 1 from delivery.program_enrollments e
                    where e.id = a.enrollment_id and e.status = 'active' and e.end_date >= current_date - 1);
  delete from delivery.snapshots s where s.last_used_at < now() - interval '30 days'
    and not exists (select 1 from delivery.assignments a where a.snapshot_id = s.id)
    and not exists (select 1 from delivery.assignments a
                    where a.previous_snapshot_ids <> '{}' and a.previous_snapshot_ids @> array[s.id]);
$$;

revoke all on function
  training.program_plan(uuid, uuid), training.apply_program_changes(uuid, integer, uuid, jsonb),
  delivery.check_day_limit(uuid, uuid[], date[]), delivery.store_program(uuid, uuid),
  delivery.program_want(delivery.program_enrollments, jsonb, date),
  delivery.sync_enrollment(delivery.program_enrollments, jsonb, date, boolean),
  delivery.close_enrollment(delivery.program_enrollments, date, uuid),
  delivery.lock_athletes(uuid, uuid[], text[]), delivery.emit_program_event(text, uuid, uuid, uuid[]),
  delivery.preview_program(uuid[], date[], date, date, boolean),
  delivery.assign_program(uuid, uuid, jsonb, date, date), delivery.end_program(uuid, uuid[], date),
  delivery.undo_program_change(uuid), delivery.update_followers(uuid, uuid[], date, boolean),
  delivery.apply_calendar_changes(jsonb), delivery.on_relationship_changed(uuid, text, uuid, jsonb), delivery.purge_old()
from public, anon, authenticated, service_role;
grant execute on function
  training.apply_program_changes(uuid, integer, uuid, jsonb), delivery.apply_calendar_changes(jsonb),
  delivery.preview_program(uuid[], date[], date, date, boolean),
  delivery.assign_program(uuid, uuid, jsonb, date, date), delivery.end_program(uuid, uuid[], date),
  delivery.undo_program_change(uuid), delivery.update_followers(uuid, uuid[], date, boolean)
to authenticated;
