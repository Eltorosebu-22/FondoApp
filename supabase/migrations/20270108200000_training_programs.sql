-- Programas de varias semanas: plantillas del coach (ADR-072 y ADR-077). Parte 3a: solo crear y editar.
--
-- Cada día guarda su propia copia de la rutina: cambiarla ahí no toca la plantilla de la que
-- salió, y borrar la plantilla no deja huecos. Aquí no se asigna nada a ningún atleta.
-- Repetible: se puede correr más de una vez.

create table if not exists training.programs (
  id              uuid        primary key,
  tenant_id       uuid        not null references training.coaches (tenant_id) on delete cascade,
  title           text        not null check (char_length(title) between 1 and 120 and title = btrim(title)),
  objective       text        check (char_length(objective) <= 500),
  phases          text[]      not null check (
    cardinality(phases) between 1 and 24 and array_position(phases, null) is null),
  version         integer     not null default 1,
  last_request_id uuid,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
comment on column training.programs.phases is 'Una por semana: base, build, peak, deload, lo que escriba el coach, o vacío. Su largo es el número de semanas.';
comment on column training.programs.version is 'Sube en cada cambio. Evita que dos equipos se pisen.';
comment on column training.programs.last_request_id is 'Último envío aplicado: un reintento no lo aplica dos veces.';
create index if not exists programs_tenant_idx on training.programs (tenant_id, updated_at desc);

create table if not exists training.program_days (
  id                uuid        primary key,
  program_id        uuid        not null references training.programs (id) on delete cascade,
  tenant_id         uuid        not null references training.coaches (tenant_id) on delete cascade,
  week_no           smallint    not null check (week_no between 1 and 24),
  weekday           smallint    not null check (weekday between 1 and 7),
  position          integer     not null default 1,
  source_workout_id uuid,
  data              jsonb       not null check (jsonb_typeof(data) = 'object'),
  is_custom         boolean     not null default false,
  version           integer     not null default 1,
  removed_at        timestamptz
);
comment on column training.program_days.weekday is '1 = lunes, 7 = domingo.';
comment on column training.program_days.source_workout_id is 'Plantilla de la que salió. Informativo: puede ya no existir.';
comment on column training.program_days.data is 'Copia de la rutina, igual que un snapshot de asignación.';
comment on column training.program_days.removed_at is 'Quitada. Se conserva un día para poder deshacer.';
create index if not exists program_days_program_idx on training.program_days (program_id, week_no, weekday, position);
create index if not exists program_days_tenant_idx on training.program_days (tenant_id);
create index if not exists program_days_removed_idx on training.program_days (removed_at) where removed_at is not null;

alter table training.programs enable row level security;
alter table training.program_days enable row level security;
revoke all on training.programs, training.program_days from public, anon, authenticated, service_role;
grant select on training.programs, training.program_days to authenticated;

-- Solo su coach. El atleta verá lo que se le asigne, nunca la plantilla.
drop policy if exists programs_select on training.programs;
create policy programs_select on training.programs for select to authenticated
  using ((select identity.is_active_user()) and tenant_id in (
    select c.tenant_id from training.coaches c where c.coach_user_id = (select auth.uid())));
drop policy if exists program_days_select on training.program_days;
create policy program_days_select on training.program_days for select to authenticated
  using ((select identity.is_active_user()) and tenant_id in (
    select c.tenant_id from training.coaches c where c.coach_user_id = (select auth.uid())));

-- Sin plan se ven, pero no se crean ni cambian (igual que las rutinas).
create or replace trigger programs_require_plan before insert or update on training.programs
  for each row when (auth.uid() is not null) execute function training.require_plan();
create or replace trigger program_days_require_plan before insert or update on training.program_days
  for each row when (auth.uid() is not null) execute function training.require_plan();


-- =============================================================================
-- RPC del coach
-- =============================================================================

-- El programa, bloqueado, solo si es suyo y no está borrado.
create or replace function training.lock_my_program(p_program_id uuid)
returns training.programs language plpgsql security definer set search_path = '' as $$
declare
  v_row training.programs;
begin
  select * into v_row from training.programs where id = p_program_id for update;
  if not found or v_row.tenant_id is distinct from identity.my_tenant_id() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_row.deleted_at is not null then
    raise exception 'El programa está borrado' using errcode = '22023';
  end if;
  return v_row;
end;
$$;

-- Tope técnico, no del plan.
create or replace function training.check_program_limit(p_tenant uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if (select count(*) from training.programs where tenant_id = p_tenant and deleted_at is null) >= 100 then
    raise exception 'Máximo 100 programas' using errcode = '54000';
  end if;
end;
$$;

create or replace function training.create_program(p_program_id uuid, p_title text, p_weeks integer default 4)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := training.creation_scope(false);
  v_owner  uuid;
begin
  if p_program_id is null or p_weeks is null or p_weeks not between 1 and 24 then
    raise exception 'Un programa tiene de 1 a 24 semanas' using errcode = '22023';
  end if;
  select tenant_id into v_owner from training.programs where id = p_program_id;
  if found then
    if v_owner = v_tenant then return p_program_id; end if;  -- reintento
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  perform training.check_program_limit(v_tenant);
  insert into training.programs (id, tenant_id, title, phases)
  values (p_program_id, v_tenant, btrim(p_title), array_fill(''::text, array[p_weeks]));
  return p_program_id;
end;
$$;

-- Varios cambios en un solo envío: todos o ninguno. Devuelve la versión nueva.
--   rename      {title?, objective?}
--   phase       {week, phase}
--   insert_week {week, from?}          nueva semana en ese lugar; con from, copia esa semana
--   remove_week {week}
--   add         {id, workout_id, week, weekday}
--   copy        {id, from_id, week, weekday}
--   move        {id, week, weekday}
--   remove      {id}
--   restore     {id, week, weekday}    deshace un remove o un remove_week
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
      group by week_no, weekday having count(*) > 3) then
    raise exception 'Máximo 3 rutinas por día' using errcode = '54000';
  end if;

  update training.programs set title = v_row.title, objective = v_row.objective, phases = v_row.phases,
    version = version + 1, last_request_id = p_request_id, updated_at = now()
  where id = p_program_id;
  return v_row.version + 1;
end;
$$;

-- Cambia la rutina de un solo día. La plantilla y los demás días quedan igual.
-- Usa la misma revisión que ajustar la rutina de un atleta.
create or replace function training.adjust_program_day(p_day_id uuid, p_expected_version integer, p_changes jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_program training.programs;
  v_day     training.program_days;
  v_data    jsonb;
begin
  v_program := training.lock_my_program((select program_id from training.program_days where id = p_day_id));
  select * into v_day from training.program_days where id = p_day_id and removed_at is null;
  if not found then
    raise exception 'Ese día ya no existe' using errcode = 'P0002';
  end if;
  v_data := training.custom_snapshot(v_program.tenant_id, v_day.data, p_changes);
  if v_data = v_day.data then return v_day.version; end if;  -- sin cambios, o un reintento
  if p_expected_version is distinct from v_day.version then
    raise exception 'La rutina cambió en otro dispositivo' using errcode = 'PT409';
  end if;
  update training.program_days set data = v_data, is_custom = true, version = version + 1 where id = p_day_id;
  update training.programs set updated_at = now() where id = v_program.id;
  return v_day.version + 1;
end;
$$;

create or replace function training.copy_program(p_program_id uuid, p_new_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := training.creation_scope(false);
  v_src    training.programs := training.lock_my_program(p_program_id);
  v_owner  uuid;
begin
  if p_new_id is null then
    raise exception 'Falta el id' using errcode = '22023';
  end if;
  select tenant_id into v_owner from training.programs where id = p_new_id;
  if found then
    if v_owner = v_tenant then return p_new_id; end if;  -- reintento
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  perform training.check_program_limit(v_tenant);
  insert into training.programs (id, tenant_id, title, objective, phases)
  values (p_new_id, v_tenant, rtrim(left(v_src.title, 112)) || ' (copia)', v_src.objective, v_src.phases);
  insert into training.program_days (id, program_id, tenant_id, week_no, weekday, position, source_workout_id, data, is_custom)
  select gen_random_uuid(), p_new_id, v_tenant, week_no, weekday, position, source_workout_id, data, is_custom
  from training.program_days where program_id = p_program_id and removed_at is null;
  return p_new_id;
end;
$$;

-- Borrar y recuperar (30 días). No toca lo que ya se asignó.
create or replace function training.set_program_deleted(p_program_id uuid, p_deleted boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := training.creation_scope(false);
  v_row    training.programs;
begin
  select * into v_row from training.programs where id = p_program_id for update;
  if not found or v_row.tenant_id is distinct from v_tenant then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_deleted is null then
    raise exception 'Cambios inválidos' using errcode = '22023';
  end if;
  if p_deleted = (v_row.deleted_at is not null) then return; end if;
  if not p_deleted then perform training.check_program_limit(v_tenant); end if;
  update training.programs set deleted_at = case when p_deleted then now() end where id = p_program_id;
end;
$$;

revoke all on function
  training.lock_my_program(uuid), training.check_program_limit(uuid),
  training.create_program(uuid, text, integer), training.apply_program_changes(uuid, integer, uuid, jsonb),
  training.adjust_program_day(uuid, integer, jsonb), training.copy_program(uuid, uuid),
  training.set_program_deleted(uuid, boolean)
from public, anon, authenticated, service_role;
grant execute on function
  training.create_program(uuid, text, integer), training.apply_program_changes(uuid, integer, uuid, jsonb),
  training.adjust_program_day(uuid, integer, jsonb), training.copy_program(uuid, uuid),
  training.set_program_deleted(uuid, boolean)
to authenticated;


-- =============================================================================
-- Limpieza diaria: la de antes, más los programas borrados y los días quitados
-- =============================================================================

create or replace function training.purge_archived()
returns void language sql security definer set search_path = '' as $$
  delete from training.programs where deleted_at < now() - interval '30 days';
  delete from training.program_days where removed_at < now() - interval '1 day';
  delete from training.workout_drafts where updated_at < now() - interval '30 days';
  delete from training.workouts where deleted_at < now() - interval '30 days';
  delete from training.exercises e
  where e.tenant_id is not null and e.archived_at < now() - interval '30 days'
    and not exists (select 1 from training.workouts w where w.exercise_ids @> array[e.id])
    and not exists (select 1 from training.workout_versions h where h.exercise_ids @> array[e.id]);
  delete from training.workout_formats f
  where f.tenant_id is not null and f.archived_at < now() - interval '30 days'
    and not exists (select 1 from training.workouts w where w.format_ids @> array[f.id])
    and not exists (select 1 from training.workout_versions h where h.format_ids @> array[f.id]);
$$;
