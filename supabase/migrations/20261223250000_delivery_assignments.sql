-- =============================================================================
-- Migración 6: delivery, parte 1 (asignar y calendario)
--
-- Idempotente. Escrituras solo por RPC, lecturas con RLS, anon sin acceso.
--
-- Lo asignado es una copia (`snapshots`): cambiar la plantilla nunca lo toca. Una copia
-- no se modifica; ajustar una asignación crea otra y la apunta (ADR-048). Dos
-- asignaciones iguales comparten la misma copia para no repetir datos.
--
-- Fuera de esta migración, a propósito: registrar resultados, 1RM y mapa corporal
-- (parte 2). Sin carga inicial de coaches: no hay usuarios todavía.
-- =============================================================================

create schema if not exists delivery;
revoke all on schema delivery from public, anon;
grant usage on schema delivery to authenticated;


-- =============================================================================
-- TRAINING: contrato para delivery. Sin grants: solo lo llaman funciones del servidor.
-- =============================================================================

create or replace function training.exercises_json(p_ids uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'name', e.name, 'group_code', e.group_code, 'equipment', e.equipment,
      'video_url', e.video_url, 'technique_notes', e.technique_notes,
      'muscles', coalesce((select jsonb_agg(jsonb_build_object(
            'code', m.code, 'region_code', m.region_code, 'role', em.role) order by em.role, m.position)
          from training.exercise_muscles em join training.muscles m on m.code = em.muscle_code
          where em.exercise_id = e.id), '[]'::jsonb)) order by e.id), '[]'::jsonb)
  from training.exercises e where e.id = any (p_ids);
$$;

create or replace function training.formats_json(p_ids uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by f.id), '[]'::jsonb)
  from training.workout_formats f where f.id = any (p_ids);
$$;

-- Copia completa de una plantilla del coach, lista para asignar.
create or replace function training.workout_snapshot(
  p_tenant uuid, p_workout_id uuid, out data jsonb, out version integer
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_row training.workouts;
begin
  select * into v_row from training.workouts
  where id = p_workout_id and tenant_id = p_tenant and deleted_at is null;
  if not found then
    raise exception 'La rutina no existe' using errcode = 'P0002';
  end if;
  if not jsonb_path_exists(v_row.content, '$.blocks[*].items[*]') then
    raise exception 'La rutina está vacía' using errcode = '22023';
  end if;
  version := v_row.version;
  data := jsonb_build_object(
    'title', v_row.title, 'objective', v_row.objective, 'discipline_code', v_row.discipline_code,
    'difficulty', v_row.difficulty, 'est_duration_min', v_row.est_duration_min,
    'equipment', v_row.equipment, 'coach_notes', v_row.coach_notes, 'content', v_row.content,
    'exercises', training.exercises_json(v_row.exercise_ids),
    'formats', training.formats_json(v_row.format_ids));
end;
$$;

-- La misma copia con cambios del coach para un atleta. Los ejercicios que ya traía se
-- conservan aunque se hayan borrado; los nuevos deben ser de Afondo o del coach.
create or replace function training.custom_snapshot(p_tenant uuid, p_base jsonb, p_changes jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_new       jsonb;
  v_exercises uuid[];
  v_formats   uuid[];
  v_old_ex    uuid[] := array(select (x ->> 'id')::uuid from jsonb_array_elements(p_base -> 'exercises') x);
  v_old_fmt   uuid[] := array(select (x ->> 'id')::uuid from jsonb_array_elements(p_base -> 'formats') x);
begin
  if jsonb_typeof(p_changes) is distinct from 'object'
     or p_changes - 'title' - 'objective' - 'est_duration_min' - 'coach_notes' - 'content' <> '{}'::jsonb
     or (p_changes ? 'title' and not (training.valid_text(p_changes -> 'title', 120)
         and btrim(p_changes ->> 'title') <> ''))
     or (p_changes ? 'objective' and p_changes -> 'objective' <> 'null'::jsonb and not training.valid_text(p_changes -> 'objective', 500))
     or (p_changes ? 'coach_notes' and p_changes -> 'coach_notes' <> 'null'::jsonb and not training.valid_text(p_changes -> 'coach_notes', 2000))
     or (p_changes ? 'est_duration_min' and p_changes -> 'est_duration_min' <> 'null'::jsonb
         and not training.valid_num(p_changes -> 'est_duration_min', 1, 600)) then
    raise exception 'Cambios inválidos' using errcode = '22023';
  end if;
  v_new := p_base || p_changes;
  if p_changes ? 'title' then
    v_new := jsonb_set(v_new, '{title}', to_jsonb(btrim(p_changes ->> 'title')));
  end if;
  if not p_changes ? 'content' then return v_new; end if;

  if not training.valid_workout_content(p_changes -> 'content') then
    raise exception 'El contenido de la rutina no es válido' using errcode = '22023';
  end if;
  if not jsonb_path_exists(p_changes -> 'content', '$.blocks[*].items[*]') then
    raise exception 'La rutina está vacía' using errcode = '22023';
  end if;
  v_exercises := array(
    select (x #>> '{}')::uuid from jsonb_path_query(v_new, '$.content.blocks[*].items[*].exercise_id') x
    union select (x #>> '{}')::uuid from jsonb_path_query(v_new, '$.content.blocks[*].items[*].alternative_exercise_id') x);
  v_formats := array(select distinct (x #>> '{}')::uuid from jsonb_path_query(v_new, '$.content.blocks[*].format_id') x);

  if exists (select 1 from unnest(v_exercises) i where i <> all (v_old_ex) and not exists (
      select 1 from training.exercises e where e.id = i and e.archived_at is null
        and (e.tenant_id is null or e.tenant_id = p_tenant))) then
    raise exception 'Un ejercicio ya no está disponible' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(v_new #> '{content,blocks}') b
      where b ? 'format_id' and (b ->> 'format_id')::uuid <> all (v_old_fmt) and not exists (
        select 1 from training.workout_formats f where f.id = (b ->> 'format_id')::uuid
          and f.archived_at is null and f.base_type = b ->> 'base_type'
          and (f.tenant_id is null or f.tenant_id = p_tenant))) then
    raise exception 'Un formato ya no está disponible' using errcode = '22023';
  end if;

  return v_new || jsonb_build_object(
    'exercises', (select coalesce(jsonb_agg(x order by x ->> 'id'), '[]'::jsonb) from (
        select x from jsonb_array_elements(p_base -> 'exercises') x where (x ->> 'id')::uuid = any (v_exercises)
        union all
        select x from jsonb_array_elements(training.exercises_json(
          array(select i from unnest(v_exercises) i where i <> all (v_old_ex)))) x) s),
    'formats', (select coalesce(jsonb_agg(x order by x ->> 'id'), '[]'::jsonb) from (
        select x from jsonb_array_elements(p_base -> 'formats') x where (x ->> 'id')::uuid = any (v_formats)
        union all
        select x from jsonb_array_elements(training.formats_json(
          array(select i from unnest(v_formats) i where i <> all (v_old_fmt)))) x) s));
end;
$$;

revoke all on function training.exercises_json(uuid[]), training.formats_json(uuid[]),
  training.workout_snapshot(uuid, uuid), training.custom_snapshot(uuid, jsonb, jsonb)
from public, anon, authenticated, service_role;


-- =============================================================================
-- Tablas
-- =============================================================================

create table if not exists delivery.coaches (
  tenant_id     uuid primary key,
  coach_user_id uuid not null
);
create index if not exists coaches_user_idx on delivery.coaches (coach_user_id);

-- Copia de `roster`. Su fila se bloquea para serializar el calendario de un atleta.
create table if not exists delivery.athlete_access (
  tenant_id       uuid        not null,
  athlete_user_id uuid        not null,
  status          text        not null check (status in ('active', 'frozen', 'ended')),
  version         integer     not null,
  updated_at      timestamptz not null default now(),
  primary key (tenant_id, athlete_user_id)
);
create index if not exists athlete_access_athlete_idx on delivery.athlete_access (athlete_user_id);

create table if not exists delivery.snapshots (
  id           uuid        primary key default gen_random_uuid(),
  tenant_id    uuid        not null,
  data         jsonb       not null,
  data_hash    text        not null,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  unique (tenant_id, data_hash)
);
comment on table delivery.snapshots is 'Copias de rutinas. `data` nunca cambia (ADR-048).';

create or replace function delivery.reject_snapshot_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Una copia asignada no se modifica' using errcode = '42501';
end;
$$;
create or replace trigger snapshots_immutable
  before update on delivery.snapshots for each row
  when (old.data is distinct from new.data or old.tenant_id is distinct from new.tenant_id
        or old.data_hash is distinct from new.data_hash)
  execute function delivery.reject_snapshot_change();

create table if not exists delivery.assignments (
  id                    uuid        primary key,
  tenant_id             uuid        not null,
  athlete_user_id       uuid        not null,
  workout_id            uuid        not null,
  workout_version       integer     not null,
  snapshot_id           uuid        not null references delivery.snapshots (id),
  previous_snapshot_ids uuid[]      not null default '{}',
  is_custom             boolean     not null default false,
  title                 text        not null,
  discipline_code       text        not null,
  est_duration_min      smallint,
  scheduled_date        date        not null,
  status                text        not null default 'scheduled'
                        check (status in ('scheduled', 'in_progress', 'completed', 'cancelled')),
  started_at            timestamptz,
  completed_at          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
comment on column delivery.assignments.previous_snapshot_ids is
  'Hasta 10. Si el atleta empezó sin señal con la copia anterior, esa es la que vale.';
create index if not exists assignments_athlete_idx
  on delivery.assignments (athlete_user_id, scheduled_date) where status <> 'cancelled';
create index if not exists assignments_tenant_idx
  on delivery.assignments (tenant_id, scheduled_date) where status <> 'cancelled';
create index if not exists assignments_tenant_athlete_idx
  on delivery.assignments (tenant_id, athlete_user_id, scheduled_date) where status <> 'cancelled';
create index if not exists assignments_workout_idx on delivery.assignments (tenant_id, workout_id, scheduled_date);
create index if not exists assignments_snapshot_idx on delivery.assignments (snapshot_id);
create index if not exists assignments_previous_idx
  on delivery.assignments using gin (previous_snapshot_ids) where previous_snapshot_ids <> '{}';
create index if not exists assignments_cancelled_idx on delivery.assignments (updated_at) where status = 'cancelled';

create table if not exists delivery.outbox (
  id           uuid        primary key default gen_random_uuid(),
  event_type   text        not null,
  tenant_id    uuid,
  payload      jsonb       not null default '{}'::jsonb,
  status       text        not null default 'pending'
               check (status in ('pending', 'processing', 'done', 'failed', 'dead')),
  attempts     integer     not null default 0,
  last_error   text,
  created_at   timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists outbox_pending_idx on delivery.outbox (created_at) where status = 'pending';

create table if not exists delivery.inbox (
  event_id    uuid        primary key,
  event_type  text        not null,
  received_at timestamptz not null default now()
);


-- =============================================================================
-- RLS
-- =============================================================================

alter table delivery.coaches        enable row level security;
alter table delivery.athlete_access enable row level security;
alter table delivery.snapshots      enable row level security;
alter table delivery.assignments    enable row level security;
alter table delivery.outbox         enable row level security;  -- sin policies
alter table delivery.inbox          enable row level security;  -- sin policies
revoke all on all tables in schema delivery from public, anon, authenticated, service_role;
grant select on delivery.coaches, delivery.athlete_access, delivery.snapshots, delivery.assignments to authenticated;

drop policy if exists coaches_select on delivery.coaches;
create policy coaches_select on delivery.coaches
  for select to authenticated using (coach_user_id = (select auth.uid()));

drop policy if exists athlete_access_select on delivery.athlete_access;
create policy athlete_access_select on delivery.athlete_access
  for select to authenticated using (
    athlete_user_id = (select auth.uid())
    or (status <> 'ended' and tenant_id in (
      select c.tenant_id from delivery.coaches c where c.coach_user_id = (select auth.uid()))));

-- El atleta congelado no ve ninguna rutina, ni las que ya hizo: podría repetirlas. Solo ve
-- sus registros (parte 2). Reaparecen si el coach sube de plan.
-- El coach ve las de sus atletas. Al terminar la relación se borran (ADR-048).
drop policy if exists assignments_select on delivery.assignments;
create policy assignments_select on delivery.assignments
  for select to authenticated using (status <> 'cancelled' and (
    (athlete_user_id = (select auth.uid()) and tenant_id in (
      select a.tenant_id from delivery.athlete_access a
      where a.athlete_user_id = (select auth.uid()) and a.status = 'active'))
    or (tenant_id, athlete_user_id) in (
      select a.tenant_id, a.athlete_user_id from delivery.athlete_access a
      join delivery.coaches c on c.tenant_id = a.tenant_id
      where c.coach_user_id = (select auth.uid()) and a.status <> 'ended')));

-- Se apoya en la policy de assignments: sin asignación visible, no hay copia.
drop policy if exists snapshots_select on delivery.snapshots;
create policy snapshots_select on delivery.snapshots
  for select to authenticated using (
    tenant_id in (select c.tenant_id from delivery.coaches c where c.coach_user_id = (select auth.uid()))
    or id in (select s.snapshot_id from delivery.assignments s
              where s.athlete_user_id = (select auth.uid()) and s.status <> 'cancelled'));


-- =============================================================================
-- Funciones internas
-- =============================================================================

create or replace function delivery.store_snapshot(p_tenant uuid, p_data jsonb)
returns uuid language sql security definer set search_path = '' as $$
  insert into delivery.snapshots (tenant_id, data, data_hash)
  values (p_tenant, p_data, encode(sha256(convert_to(p_data::text, 'UTF8')), 'hex'))
  on conflict (tenant_id, data_hash) do update set last_used_at = now()
  returning id;
$$;

-- Desde hoy y hasta un año. Un día de margen, porque "hoy" cambia según la zona horaria.
create or replace function delivery.check_date(p_date date)
returns void language plpgsql stable set search_path = '' as $$
begin
  if p_date is null or p_date < (now() at time zone 'UTC')::date - 1
     or p_date > (now() at time zone 'UTC')::date + 366 then
    raise exception 'Fecha inválida' using errcode = '22023';
  end if;
end;
$$;


-- =============================================================================
-- RPC
-- =============================================================================

-- Todos los cambios del calendario juntos: se aplican todos o ninguno. Hasta 500.
--   {"op":"add","id":…,"athlete_user_id":…,"workout_id":…,"date":"2026-12-28"}
--   {"op":"copy","id":…,"athlete_user_id":…,"from_assignment_id":…,"date":…}  (repetir semana)
--   {"op":"move","id":…,"date":…}
--   {"op":"cancel","id":…}
-- Los id los genera la app: si reintenta, no se duplica.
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

  if exists (
    select 1 from delivery.assignments a
    where a.tenant_id = v_tenant and a.athlete_user_id = any (v_athletes) and a.status <> 'cancelled'
      and a.scheduled_date in (select (l ->> 'date')::date from jsonb_array_elements(v_log) l)
    group by a.athlete_user_id, a.scheduled_date having count(*) > 3
  ) then
    raise exception 'Máximo 3 rutinas por día para un atleta' using errcode = '54000';
  end if;

  -- Un evento por atleta y tipo, para no mandarle un correo por cada fecha.
  insert into delivery.outbox (event_type, tenant_id, payload)
  select l ->> 'type', v_tenant, jsonb_build_object('tenant_id', v_tenant, 'athlete_user_id', l ->> 'athlete',
    'assignment_ids', jsonb_agg(l -> 'id'), 'first_date', min(l ->> 'date'), 'last_date', max(l ->> 'date'))
  from jsonb_array_elements(v_log) l group by l ->> 'type', l ->> 'athlete';
end;
$$;

-- Cambia lo asignado a un atleta ese día, sin tocar la plantilla. Solo antes de empezarla.
-- p_changes: title, objective, est_duration_min, coach_notes, content. Devuelve la copia nueva.
create or replace function delivery.adjust_assignment(
  p_assignment_id uuid, p_expected_snapshot_id uuid, p_changes jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_row    delivery.assignments;
  v_base   jsonb;
  v_data   jsonb;
  v_new    uuid;
begin
  select * into v_row from delivery.assignments where id = p_assignment_id for update;
  if not found or v_row.tenant_id is distinct from v_tenant or not exists (
      select 1 from delivery.athlete_access a where a.tenant_id = v_tenant
        and a.athlete_user_id = v_row.athlete_user_id and a.status = 'active') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_row.status <> 'scheduled' then
    raise exception 'Esa rutina ya se empezó o se quitó' using errcode = '22023';
  end if;

  select data into v_base from delivery.snapshots where id = v_row.snapshot_id;
  v_data := training.custom_snapshot(v_tenant, v_base, p_changes);
  if v_data = v_base then return v_row.snapshot_id; end if;  -- sin cambios, o un reintento
  if p_expected_snapshot_id is distinct from v_row.snapshot_id then
    raise exception 'La rutina asignada cambió en otro dispositivo' using errcode = 'PT409';
  end if;

  v_new := delivery.store_snapshot(v_tenant, v_data);
  update delivery.assignments set
    snapshot_id = v_new, is_custom = true, title = v_data ->> 'title',
    est_duration_min = (v_data ->> 'est_duration_min')::smallint,
    previous_snapshot_ids = (array_remove(v_row.snapshot_id || previous_snapshot_ids, v_new))[1:10],
    updated_at = now()
  where id = p_assignment_id;

  insert into delivery.outbox (event_type, tenant_id, payload)
  values ('AssignmentAdjusted', v_tenant, jsonb_build_object('tenant_id', v_tenant,
    'athlete_user_id', v_row.athlete_user_id, 'assignment_id', v_row.id, 'date', v_row.scheduled_date));
  return v_new;
end;
$$;

-- El atleta la empieza el día que quiera. Manda la copia que tiene en pantalla: si empezó
-- sin señal y el coach la ajustó mientras, vale la que él vio. Desde aquí ya no cambia.
create or replace function delivery.start_assignment(p_assignment_id uuid, p_snapshot_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row delivery.assignments;
begin
  select * into v_row from delivery.assignments where id = p_assignment_id for update;
  if not found or not identity.is_active_user() or v_row.athlete_user_id is distinct from auth.uid()
     or not exists (select 1 from delivery.athlete_access a where a.tenant_id = v_row.tenant_id
          and a.athlete_user_id = v_row.athlete_user_id and a.status = 'active') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_row.status in ('in_progress', 'completed') and v_row.snapshot_id = p_snapshot_id then return; end if;
  if v_row.status <> 'scheduled' then
    raise exception 'Esa rutina ya se empezó o se quitó' using errcode = '22023';
  end if;
  if p_snapshot_id is null or (p_snapshot_id <> v_row.snapshot_id and p_snapshot_id <> all (v_row.previous_snapshot_ids)) then
    raise exception 'Actualiza la rutina antes de empezar' using errcode = 'PT409';
  end if;

  update delivery.assignments a set
    status = 'in_progress', started_at = now(), snapshot_id = s.id, previous_snapshot_ids = '{}',
    title = s.data ->> 'title', est_duration_min = (s.data ->> 'est_duration_min')::smallint, updated_at = now()
  from delivery.snapshots s where a.id = p_assignment_id and s.id = p_snapshot_id;
  if not found then
    raise exception 'Actualiza la rutina antes de empezar' using errcode = 'PT409';
  end if;

  insert into delivery.outbox (event_type, tenant_id, payload)
  values ('WorkoutStarted', v_row.tenant_id, jsonb_build_object('tenant_id', v_row.tenant_id,
    'athlete_user_id', v_row.athlete_user_id, 'assignment_id', v_row.id));
end;
$$;


-- =============================================================================
-- Eventos y limpieza
-- =============================================================================

create or replace function delivery.on_coach_role_granted(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into delivery.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;
  insert into delivery.coaches (tenant_id, coach_user_id)
  values (p_tenant_id, (p_payload ->> 'user_id')::uuid);
end;
$$;

-- Al terminar la relación se borran las rutinas puestas, para los dos. Así no se puede
-- rotar atletas en el plan Gratis ni se guardan datos de quien ya se fue. Lo que el atleta
-- anotó vive aparte, en sus registros (parte 2).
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
  end if;
end;
$$;

-- Tras 30 días se borra lo cancelado y las copias que ya nadie usa.
create or replace function delivery.purge_old()
returns void language sql security definer set search_path = '' as $$
  delete from delivery.assignments where status = 'cancelled' and updated_at < now() - interval '30 days';
  delete from delivery.snapshots s where s.last_used_at < now() - interval '30 days'
    and not exists (select 1 from delivery.assignments a where a.snapshot_id = s.id)
    and not exists (select 1 from delivery.assignments a
                    where a.previous_snapshot_ids <> '{}' and a.previous_snapshot_ids @> array[s.id]);
$$;

revoke all on all functions in schema delivery from public, anon, authenticated, service_role;
grant execute on function
  delivery.apply_calendar_changes(jsonb),
  delivery.adjust_assignment(uuid, uuid, jsonb),
  delivery.start_assignment(uuid, uuid)
to authenticated;

select cron.schedule('purge-delivery', '37 9 * * *', 'select delivery.purge_old()');

insert into ops.event_handlers (event_type, consumer, handler_function) values
  ('CoachRoleGranted',          'delivery', 'on_coach_role_granted'),
  ('AthleteJoinedRoster',       'delivery', 'on_relationship_changed'),
  ('CoachingRelationshipEnded', 'delivery', 'on_relationship_changed')
on conflict (event_type, consumer) do update set handler_function = excluded.handler_function;
