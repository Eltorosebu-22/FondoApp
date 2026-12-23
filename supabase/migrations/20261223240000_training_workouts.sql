-- =============================================================================
-- Migración 5: training, parte 2 (rutinas)
--
-- Idempotente. Escrituras solo por RPC, lecturas con RLS, anon sin acceso.
--
-- Toda rutina guardada es una plantilla. Los cambios para un atleta se hacen al
-- asignar, sobre la copia que guarda `delivery`; la plantilla no se toca (ADR-047).
--
-- También cambia de 1 año a 30 días el borrado definitivo de ejercicios y formatos,
-- y evita borrar los que todavía use una rutina.
-- =============================================================================


-- =============================================================================
-- Validación del contenido (JSONB)
-- kg en gramos, distancia en metros, tiempos en ms. RPE y porcentajes aceptan medios.
-- =============================================================================

create or replace function training.valid_num(v jsonb, lo numeric, hi numeric, halves boolean default false)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case
    when jsonb_typeof(v) <> 'number' then false
    when (v #>> '{}') !~ (case when halves then '^[0-9]{1,9}(\.[05])?$' else '^[0-9]{1,9}$' end) then false
    else (v #>> '{}')::numeric between lo and hi end, false);
$$;

-- Número, o rango {"min":8,"max":12}.
create or replace function training.valid_range(v jsonb, lo numeric, hi numeric, halves boolean default false)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case jsonb_typeof(v)
    when 'number' then training.valid_num(v, lo, hi, halves)
    when 'object' then case
      when v - 'min' - 'max' <> '{}'::jsonb then false
      when not (training.valid_num(v -> 'min', lo, hi, halves) and training.valid_num(v -> 'max', lo, hi, halves)) then false
      else (v ->> 'min')::numeric <= (v ->> 'max')::numeric end
    else false end, false);
$$;

create or replace function training.valid_text(v jsonb, p_max integer)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(v) = 'string' and char_length(v #>> '{}') between 1 and p_max, false);
$$;

create or replace function training.valid_uuid(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(v) = 'string'
    and (v #>> '{}') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', false);
$$;

create or replace function training.valid_key(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^[A-Za-z0-9_-]{1,40}$', false);
$$;

-- Reps: número, rango o esquema "10-8-6-4-2".
create or replace function training.valid_reps(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(v) = 'string'
    then (v #>> '{}') ~ '^[0-9]{1,3}(-[0-9]{1,3}){1,19}$'
    else training.valid_range(v, 1, 1000) end, false);
$$;

create or replace function training.valid_load(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case
    when jsonb_typeof(v) <> 'object' or v - 'unit' - 'value' - 'mode' <> '{}'::jsonb then false
    when v ? 'mode' and not coalesce(v ->> 'mode' in ('total', 'per_hand', 'added', 'assisted'), false) then false
    else case v ->> 'unit'
      when 'none'    then not v ? 'value'
      when 'kg'      then training.valid_range(v -> 'value', 0, 1000000)
      when 'pct_1rm' then training.valid_range(v -> 'value', 1, 150, true)
      when 'pct_bw'  then training.valid_range(v -> 'value', 1, 500, true)
      when 'band'    then training.valid_num(v -> 'value', 1, 5)
      when 'machine' then training.valid_range(v -> 'value', 1, 100)
      when 'rpe'     then training.valid_range(v -> 'value', 1, 10, true)
      else false end
    end, false);
$$;

create or replace function training.valid_technique(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(v) <> 'object' then false else
    case v ->> 'type'
      when 'straight'   then v - 'type' = '{}'::jsonb
      when 'cluster'    then v - 'type' - 'groups' - 'reps' - 'pause_ms' = '{}'::jsonb
        and training.valid_num(v -> 'groups', 2, 20) and training.valid_num(v -> 'reps', 1, 50)
        and training.valid_num(v -> 'pause_ms', 1000, 300000)
      when 'drop_set'   then v - 'type' - 'drops' - 'drop_pct' = '{}'::jsonb
        and training.valid_num(v -> 'drops', 1, 10) and training.valid_num(v -> 'drop_pct', 1, 90)
      when 'rest_pause' then v - 'type' - 'pauses' - 'pause_ms' = '{}'::jsonb
        and training.valid_num(v -> 'pauses', 1, 10) and training.valid_num(v -> 'pause_ms', 1000, 300000)
      when 'myo_reps'   then v - 'type' - 'mini_sets' - 'reps' - 'pause_ms' = '{}'::jsonb
        and training.valid_num(v -> 'mini_sets', 1, 20) and training.valid_num(v -> 'reps', 1, 50)
        and training.valid_num(v -> 'pause_ms', 1000, 300000)
      else false end end, false);
$$;

-- Una serie de `set_list`, cuando las series son distintas entre sí.
create or replace function training.valid_set(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(v) <> 'object' then false else
    coalesce(v ->> 'kind' in ('warmup', 'normal', 'top', 'backoff', 'failure'), false)
    and not exists (select 1 from jsonb_each(v) e where not case e.key
      when 'kind' then true
      when 'reps' then training.valid_range(e.value, 1, 1000)
      when 'load' then training.valid_load(e.value)
      when 'rir'  then training.valid_range(e.value, 0, 10)
      else false end) end, false);
$$;

create or replace function training.valid_item(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(v) <> 'object' then false else
    training.valid_key(v -> 'key')
    and coalesce(v ->> 'type' in ('exercise', 'cardio', 'interval', 'station', 'transition'), false)
    and (v ->> 'type' <> 'exercise' or v ? 'exercise_id')
    and not exists (select 1 from jsonb_each(v) e where not case e.key
      when 'key'                     then true
      when 'type'                    then true
      when 'exercise_id'             then training.valid_uuid(e.value)
      when 'alternative_exercise_id' then training.valid_uuid(e.value)
      when 'sets'          then training.valid_range(e.value, 1, 100)
      when 'reps'          then training.valid_reps(e.value)
      when 'load'          then training.valid_load(e.value)
      when 'rir'           then training.valid_range(e.value, 0, 10)
      when 'rpe'           then training.valid_range(e.value, 1, 10, true)
      when 'technique'     then training.valid_technique(e.value)
      when 'rounds'        then training.valid_range(e.value, 1, 100)
      when 'work_ms'       then training.valid_num(e.value, 1000, 86400000)
      when 'rest_ms'       then training.valid_num(e.value, 0, 3600000)
      when 'rest_after_ms' then training.valid_num(e.value, 0, 3600000)
      when 'duration_ms'   then training.valid_range(e.value, 1000, 86400000)
      when 'distance_m'    then training.valid_range(e.value, 1, 500000)
      when 'calories'      then training.valid_range(e.value, 1, 10000)
      when 'pace_ms_per_km' then training.valid_range(e.value, 60000, 3600000)
      when 'hr_zone'       then training.valid_range(e.value, 1, 5)
      when 'power_w'       then training.valid_range(e.value, 1, 3000)
      when 'cadence_rpm'   then training.valid_range(e.value, 1, 300)
      when 'height_cm'     then training.valid_num(e.value, 1, 300)
      when 'incline_pct'   then training.valid_range(e.value, 0, 50, true)
      when 'unilateral'    then jsonb_typeof(e.value) = 'boolean'
      when 'superset_next' then jsonb_typeof(e.value) = 'boolean'
      when 'notes'         then training.valid_text(e.value, 500)
      when 'video_url'     then training.valid_text(e.value, 300) and training.valid_video_url(e.value #>> '{}')
      when 'tempo' then case when jsonb_typeof(e.value) <> 'array' then false else
        jsonb_array_length(e.value) = 4 and not exists (
          select 1 from jsonb_array_elements(e.value) t
          where not (t = '"X"'::jsonb or training.valid_num(t, 0, 60))) end
      when 'set_list' then case when jsonb_typeof(e.value) <> 'array' then false else
        jsonb_array_length(e.value) between 1 and 30 and not exists (
          select 1 from jsonb_array_elements(e.value) s where not training.valid_set(s)) end
      else false end) end, false);
$$;

create or replace function training.valid_block(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(v) <> 'object'
      or v - 'key' - 'name' - 'format_id' - 'base_type' - 'parameters' - 'notes' - 'items' <> '{}'::jsonb
      or jsonb_typeof(v -> 'items') is distinct from 'array' then false else
    training.valid_key(v -> 'key') and training.valid_text(v -> 'name', 60)
    and coalesce(v ->> 'base_type' in ('sets', 'amrap', 'emom', 'for_time', 'intervals', 'free'), false)
    and training.valid_format_parameters(v ->> 'base_type', coalesce(v -> 'parameters', '{}'::jsonb))
    and (not v ? 'format_id' or training.valid_uuid(v -> 'format_id'))
    and (not v ? 'notes' or training.valid_text(v -> 'notes', 500))
    and jsonb_array_length(v -> 'items') <= 40
    and not exists (select 1 from jsonb_array_elements(v -> 'items') i where not training.valid_item(i)) end, false);
$$;

-- {"schema":1,"blocks":[...]}. Las `key` no se repiten: los resultados se ligan a ellas.
create or replace function training.valid_workout_content(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(v) <> 'object' or v - 'schema' - 'blocks' <> '{}'::jsonb
      or v -> 'schema' is distinct from '1'::jsonb
      or jsonb_typeof(v -> 'blocks') is distinct from 'array'
      or octet_length(v::text) > 100000 then false
    when jsonb_array_length(v -> 'blocks') > 20
      or exists (select 1 from jsonb_array_elements(v -> 'blocks') b where not training.valid_block(b)) then false
    else not exists (select 1 from jsonb_array_elements(v -> 'blocks') b group by b ->> 'key' having count(*) > 1)
     and not exists (select 1 from jsonb_array_elements(v -> 'blocks') b, jsonb_array_elements(b -> 'items') i
                     group by i ->> 'key' having count(*) > 1) end, false);
$$;


-- =============================================================================
-- Tablas
-- =============================================================================

-- Copia de `coaching`: ¿el coach está en el directorio?
alter table training.coaches add column if not exists is_listed boolean not null default false;

-- Copia de `billing`. null = sin límite del plan. Todos empiezan en Gratis (ADR-021).
create table if not exists training.entitlements (
  tenant_id    uuid        primary key references training.coaches (tenant_id) on delete cascade,
  max_workouts integer     default 10 check (max_workouts >= 0),
  updated_at   timestamptz not null default now()
);
insert into training.entitlements (tenant_id) select tenant_id from training.coaches on conflict do nothing;

-- Copia de `roster`: quién es atleta de quién.
create table if not exists training.athlete_access (
  tenant_id       uuid        not null,
  athlete_user_id uuid        not null,
  status          text        not null check (status in ('active', 'frozen', 'ended')),
  version         integer     not null,
  updated_at      timestamptz not null default now(),
  primary key (tenant_id, athlete_user_id)
);
create index if not exists athlete_access_athlete_idx
  on training.athlete_access (athlete_user_id, tenant_id) where status = 'active';

create table if not exists training.workouts (
  id               uuid        primary key,
  tenant_id        uuid        not null references training.coaches (tenant_id) on delete cascade,
  title            text        not null check (char_length(title) between 1 and 120 and title = btrim(title)),
  objective        text        check (char_length(objective) <= 500),
  discipline_code  text        not null references training.disciplines (code),
  difficulty       text        not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  est_duration_min smallint    check (est_duration_min between 1 and 600),
  equipment        text[]      not null default '{}' check (cardinality(equipment) <= 20),
  coach_notes      text        check (char_length(coach_notes) <= 2000),
  visibility       text        not null default 'private' check (visibility in ('private', 'athletes', 'public')),
  version          integer     not null default 1,
  content          jsonb       not null default '{"schema":1,"blocks":[]}'::jsonb
                   check (training.valid_workout_content(content)),
  exercise_ids     uuid[]      not null default '{}',
  format_ids       uuid[]      not null default '{}',
  deleted_at       timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
comment on column training.workouts.version is 'Sube en cada guardado. Evita que dos dispositivos se pisen.';
comment on column training.workouts.exercise_ids is 'Derivado de content por los RPC de guardado.';
create index if not exists workouts_tenant_idx on training.workouts (tenant_id, updated_at desc) where deleted_at is null;
create index if not exists workouts_shared_idx on training.workouts (tenant_id) where visibility <> 'private' and deleted_at is null;
create index if not exists workouts_exercises_idx on training.workouts using gin (exercise_ids);
create index if not exists workouts_formats_idx on training.workouts using gin (format_ids);
create index if not exists workouts_discipline_idx on training.workouts (discipline_code);
create index if not exists workouts_deleted_idx on training.workouts (deleted_at) where deleted_at is not null;

-- Las últimas 10 versiones guardadas, para regresar si el coach se equivocó.
-- Para regresar, la app abre una versión y la guarda con `save_workout`.
create table if not exists training.workout_versions (
  workout_id   uuid        not null references training.workouts (id) on delete cascade,
  version      integer     not null,
  data         jsonb       not null,
  exercise_ids uuid[]      not null,
  format_ids   uuid[]      not null,
  replaced_at  timestamptz not null default now(),
  primary key (workout_id, version)
);
create index if not exists workout_versions_exercises_idx on training.workout_versions using gin (exercise_ids);
create index if not exists workout_versions_formats_idx on training.workout_versions using gin (format_ids);


-- =============================================================================
-- RLS
-- =============================================================================

alter table training.entitlements   enable row level security;
alter table training.athlete_access enable row level security;
alter table training.workouts       enable row level security;
alter table training.workout_versions enable row level security;
revoke all on training.entitlements, training.athlete_access, training.workouts, training.workout_versions
  from public, anon, authenticated, service_role;
grant select on training.entitlements, training.athlete_access, training.workouts,
  training.workout_versions to authenticated;

-- Coaches del directorio. Ese dato ya es visible para cualquiera con sesión.
create or replace function training.listed_tenants()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select tenant_id from training.coaches where is_listed;
$$;

drop policy if exists entitlements_select on training.entitlements;
create policy entitlements_select on training.entitlements
  for select to authenticated using (tenant_id in (
    select c.tenant_id from training.coaches c where c.coach_user_id = (select auth.uid())));

drop policy if exists athlete_access_select on training.athlete_access;
create policy athlete_access_select on training.athlete_access
  for select to authenticated using (athlete_user_id = (select auth.uid()));

-- El coach ve las suyas, también las borradas. Los demás, según la audiencia (ADR-033).
drop policy if exists workouts_select on training.workouts;
create policy workouts_select on training.workouts
  for select to authenticated using (
    tenant_id in (select c.tenant_id from training.coaches c where c.coach_user_id = (select auth.uid()))
    or (deleted_at is null and visibility <> 'private' and tenant_id in (
          select a.tenant_id from training.athlete_access a
          where a.athlete_user_id = (select auth.uid()) and a.status = 'active'))
    or (deleted_at is null and visibility = 'public' and tenant_id in (select training.listed_tenants()))
  );

-- Solo el dueño, aunque la rutina sea para todos: una versión vieja puede traer algo que quitó.
drop policy if exists workout_versions_select on training.workout_versions;
create policy workout_versions_select on training.workout_versions
  for select to authenticated using (workout_id in (
    select w.id from training.workouts w join training.coaches c on c.tenant_id = w.tenant_id
    where c.coach_user_id = (select auth.uid())));


-- =============================================================================
-- Funciones internas
-- =============================================================================

-- Bloquea el límite del coach: con un lugar libre y dos toques a la vez, pasa uno.
-- Las borradas no cuentan, con un tope total para no llenar la base.
create or replace function training.check_workout_limit(p_tenant uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_max    integer;
  v_active integer;
  v_total  integer;
begin
  select max_workouts into v_max from training.entitlements where tenant_id = p_tenant for update;
  if not found then
    raise exception 'Tu perfil de coach se está preparando' using errcode = 'P0002';
  end if;
  select count(*) filter (where deleted_at is null), count(*) into v_active, v_total
  from training.workouts where tenant_id = p_tenant;
  if v_active >= v_max then
    raise exception 'Llegaste al límite de rutinas de tu plan' using errcode = '54000';
  end if;
  if v_total >= least(v_max * 10, 2000) then
    raise exception 'Llegaste al máximo de rutinas' using errcode = '54000';
  end if;
end;
$$;

-- Revisa el contenido y saca qué ejercicios y formatos usa. Solo acepta los de Afondo o
-- los del propio coach. Uno archivado se acepta solo si la rutina ya lo tenía,
-- ahora o en una versión guardada.
create or replace function training.resolve_content(
  p_tenant uuid, p_content jsonb, p_old_exercises uuid[], p_old_formats uuid[],
  out exercise_ids uuid[], out format_ids uuid[]
)
language plpgsql security definer set search_path = '' as $$
begin
  if not training.valid_workout_content(p_content) then
    raise exception 'El contenido de la rutina no es válido' using errcode = '22023';
  end if;
  exercise_ids := array(
    select (x #>> '{}')::uuid from jsonb_path_query(p_content, '$.blocks[*].items[*].exercise_id') x
    union select (x #>> '{}')::uuid from jsonb_path_query(p_content, '$.blocks[*].items[*].alternative_exercise_id') x);
  format_ids := array(
    select distinct (x #>> '{}')::uuid from jsonb_path_query(p_content, '$.blocks[*].format_id') x);

  if exists (select 1 from unnest(exercise_ids) i where not exists (
      select 1 from training.exercises e where e.id = i
        and (e.tenant_id is null or e.tenant_id = p_tenant)
        and (e.archived_at is null or e.id = any (p_old_exercises)))) then
    raise exception 'Un ejercicio ya no está disponible' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_content -> 'blocks') b where b ? 'format_id' and not exists (
      select 1 from training.workout_formats f where f.id = (b ->> 'format_id')::uuid
        and f.base_type = b ->> 'base_type'
        and (f.tenant_id is null or f.tenant_id = p_tenant)
        and (f.archived_at is null or f.id = any (p_old_formats)))) then
    raise exception 'Un formato ya no está disponible' using errcode = '22023';
  end if;
end;
$$;


-- =============================================================================
-- RPC
-- =============================================================================

-- El id lo genera la app: si se pierde la señal y reintenta, no se crea dos veces.
create or replace function training.create_workout(
  p_workout_id uuid, p_title text default 'Rutina nueva', p_discipline_code text default 'strength'
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := training.creation_scope(false);
  v_owner  uuid;
begin
  if p_workout_id is null then
    raise exception 'Falta el id' using errcode = '22023';
  end if;
  select tenant_id into v_owner from training.workouts where id = p_workout_id;
  if found then
    if v_owner = v_tenant then return p_workout_id; end if;
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  perform training.check_workout_limit(v_tenant);
  insert into training.workouts (id, tenant_id, title, discipline_code)
  values (p_workout_id, v_tenant, btrim(p_title), p_discipline_code);

  insert into training.outbox (event_type, tenant_id, payload)
  values ('WorkoutCreated', v_tenant, jsonb_build_object('workout_id', p_workout_id, 'tenant_id', v_tenant));
  return p_workout_id;
end;
$$;

-- Botón "Guardar". null = no cambiar; '' = borrar el texto. Devuelve la versión nueva.
-- Lo que había antes queda en `workout_versions`.
create or replace function training.save_workout(
  p_workout_id       uuid,
  p_expected_version integer,
  p_title            text     default null,
  p_objective        text     default null,
  p_discipline_code  text     default null,
  p_difficulty       text     default null,
  p_est_duration_min smallint default null,
  p_equipment        text[]   default null,
  p_coach_notes      text     default null,
  p_content          jsonb    default null
)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_old training.workouts;
  v_new training.workouts;
begin
  select * into v_old from training.workouts where id = p_workout_id for update;
  if not found or v_old.tenant_id is distinct from identity.my_tenant_id() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_old.deleted_at is not null then
    raise exception 'La rutina está borrada' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_equipment) q where q is null or char_length(btrim(q)) not between 1 and 40) then
    raise exception 'Material inválido' using errcode = '22023';
  end if;

  v_new := v_old;
  v_new.title            := coalesce(btrim(p_title), v_old.title);
  v_new.objective        := case when p_objective is null then v_old.objective else nullif(btrim(p_objective), '') end;
  v_new.discipline_code  := coalesce(p_discipline_code, v_old.discipline_code);
  v_new.difficulty       := coalesce(p_difficulty, v_old.difficulty);
  v_new.est_duration_min := coalesce(p_est_duration_min, v_old.est_duration_min);
  v_new.equipment        := coalesce(p_equipment, v_old.equipment);
  v_new.coach_notes      := case when p_coach_notes is null then v_old.coach_notes else nullif(btrim(p_coach_notes), '') end;
  v_new.content          := coalesce(p_content, v_old.content);

  -- Sin cambios, o un reintento de algo que sí se guardó.
  if v_new is not distinct from v_old then
    return v_old.version;
  end if;
  if p_expected_version is distinct from v_old.version then
    raise exception 'La rutina cambió en otro dispositivo' using errcode = 'PT409';
  end if;
  if v_new.content is distinct from v_old.content then
    select r.exercise_ids, r.format_ids into v_new.exercise_ids, v_new.format_ids
    from training.resolve_content(v_old.tenant_id, v_new.content,
      array(select unnest(v_old.exercise_ids) union
            select unnest(h.exercise_ids) from training.workout_versions h where h.workout_id = p_workout_id),
      array(select unnest(v_old.format_ids) union
            select unnest(h.format_ids) from training.workout_versions h where h.workout_id = p_workout_id)) r;
  end if;

  insert into training.workout_versions (workout_id, version, data, exercise_ids, format_ids)
  values (p_workout_id, v_old.version, jsonb_build_object(
      'title', v_old.title, 'objective', v_old.objective, 'discipline_code', v_old.discipline_code,
      'difficulty', v_old.difficulty, 'est_duration_min', v_old.est_duration_min,
      'equipment', v_old.equipment, 'coach_notes', v_old.coach_notes, 'content', v_old.content),
    v_old.exercise_ids, v_old.format_ids);
  delete from training.workout_versions
  where workout_id = p_workout_id and version <= v_old.version - 10;

  update training.workouts set
    title = v_new.title, objective = v_new.objective, discipline_code = v_new.discipline_code,
    difficulty = v_new.difficulty, est_duration_min = v_new.est_duration_min, equipment = v_new.equipment,
    coach_notes = v_new.coach_notes, content = v_new.content, exercise_ids = v_new.exercise_ids,
    format_ids = v_new.format_ids, version = v_old.version + 1, updated_at = now()
  where id = p_workout_id;
  return v_old.version + 1;
end;
$$;

-- La copia nace privada y ocupa un lugar del plan.
create or replace function training.copy_workout(p_workout_id uuid, p_new_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := training.creation_scope(false);
  v_src    training.workouts;
  v_owner  uuid;
begin
  select * into v_src from training.workouts
  where id = p_workout_id and tenant_id = v_tenant and deleted_at is null;
  if not found then
    raise exception 'La rutina no existe' using errcode = 'P0002';
  end if;
  if p_new_id is null then
    raise exception 'Falta el id' using errcode = '22023';
  end if;
  select tenant_id into v_owner from training.workouts where id = p_new_id;
  if found then
    if v_owner = v_tenant and p_new_id <> p_workout_id then return p_new_id; end if;
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  perform training.check_workout_limit(v_tenant);

  insert into training.workouts (id, tenant_id, title, objective, discipline_code, difficulty,
    est_duration_min, equipment, coach_notes, content, exercise_ids, format_ids)
  values (p_new_id, v_tenant, btrim(left(v_src.title, 112)) || ' (copia)', v_src.objective, v_src.discipline_code,
    v_src.difficulty, v_src.est_duration_min, v_src.equipment, v_src.coach_notes, v_src.content,
    v_src.exercise_ids, v_src.format_ids);

  insert into training.outbox (event_type, tenant_id, payload)
  values ('WorkoutCreated', v_tenant, jsonb_build_object('workout_id', p_new_id, 'tenant_id', v_tenant));
  return p_new_id;
end;
$$;

-- `public` se puede elegir sin aprobación: la ven sus atletas, y todos cuando el admin apruebe al coach.
create or replace function training.set_workout_visibility(p_workout_id uuid, p_visibility text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row training.workouts;
begin
  select * into v_row from training.workouts where id = p_workout_id for update;
  if not found or v_row.tenant_id is distinct from identity.my_tenant_id() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_row.deleted_at is not null then
    raise exception 'La rutina está borrada' using errcode = '22023';
  end if;
  if p_visibility is null then
    raise exception 'Valor inválido' using errcode = '22023';
  end if;
  if v_row.visibility = p_visibility then return; end if;

  update training.workouts set visibility = p_visibility, updated_at = now() where id = p_workout_id;
  if p_visibility <> 'private' then
    insert into training.outbox (event_type, tenant_id, payload)
    values ('WorkoutPublished', v_row.tenant_id, jsonb_build_object(
      'workout_id', p_workout_id, 'tenant_id', v_row.tenant_id, 'visibility', p_visibility));
  end if;
end;
$$;

-- Borrar (se recupera durante 30 días) o recuperar. Recuperar respeta el límite del plan.
create or replace function training.set_workout_deleted(p_workout_id uuid, p_deleted boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row training.workouts;
begin
  select * into v_row from training.workouts where id = p_workout_id for update;
  if not found or v_row.tenant_id is distinct from identity.my_tenant_id() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_deleted is null or p_deleted = (v_row.deleted_at is not null) then
    raise exception 'La rutina ya está así' using errcode = '22023';
  end if;
  if not p_deleted then
    perform training.check_workout_limit(v_row.tenant_id);
  end if;
  update training.workouts
  set deleted_at = case when p_deleted then now() end, updated_at = now()
  where id = p_workout_id;
end;
$$;

-- La rutina completa con sus ejercicios y formatos. Es definer porque el atleta no puede
-- leer los ejercicios propios del coach: aquí solo recibe los de una rutina que sí puede ver.
create or replace function training.get_workout(p_workout_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_row training.workouts;
begin
  select w.* into v_row from training.workouts w
  join training.coaches c on c.tenant_id = w.tenant_id
  where w.id = p_workout_id and identity.is_active_user() and (
    c.coach_user_id = v_uid
    or (w.deleted_at is null and w.visibility <> 'private' and exists (
          select 1 from training.athlete_access a
          where a.tenant_id = w.tenant_id and a.athlete_user_id = v_uid and a.status = 'active'))
    or (w.deleted_at is null and w.visibility = 'public' and c.is_listed));
  if not found then
    raise exception 'La rutina no existe' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'workout', to_jsonb(v_row) - 'exercise_ids' - 'format_ids',
    'exercises', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'name', e.name, 'group_code', e.group_code, 'equipment', e.equipment,
        'video_url', e.video_url, 'technique_notes', e.technique_notes,
        'muscles', coalesce((select jsonb_agg(jsonb_build_object(
              'code', m.code, 'region_code', m.region_code, 'role', em.role) order by em.role, m.position)
            from training.exercise_muscles em join training.muscles m on m.code = em.muscle_code
            where em.exercise_id = e.id), '[]'::jsonb)) order by e.name)
      from training.exercises e where e.id = any (v_row.exercise_ids)), '[]'::jsonb),
    'formats', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by f.name)
      from training.workout_formats f where f.id = any (v_row.format_ids)), '[]'::jsonb));
end;
$$;


-- =============================================================================
-- Eventos y limpieza
-- =============================================================================

create or replace function training.on_coach_role_granted(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into training.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;
  insert into training.coaches (tenant_id, coach_user_id)
  values (p_tenant_id, (p_payload ->> 'user_id')::uuid);
  insert into training.entitlements (tenant_id) values (p_tenant_id);
end;
$$;

create or replace function training.on_coach_listing_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into training.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;
  update training.coaches set is_listed = (p_event_type = 'CoachListed'), updated_at = now()
  where tenant_id = p_tenant_id;
end;
$$;

create or replace function training.on_relationship_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into training.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;
  insert into training.athlete_access as a (tenant_id, athlete_user_id, status, version)
  values (p_tenant_id, (p_payload ->> 'athlete_user_id')::uuid,
          p_payload ->> 'status', (p_payload ->> 'version')::integer)
  on conflict (tenant_id, athlete_user_id) do update set
    status = excluded.status, version = excluded.version, updated_at = now()
  where a.version < excluded.version;
end;
$$;

-- A los 30 días se borra de verdad. Primero las rutinas, para soltar lo que usaban.
-- Un ejercicio o formato que todavía usa una rutina se queda. Lo de Afondo no se toca.
create or replace function training.purge_archived()
returns void language sql security definer set search_path = '' as $$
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

revoke all on function
  training.valid_num(jsonb, numeric, numeric, boolean), training.valid_range(jsonb, numeric, numeric, boolean),
  training.valid_text(jsonb, integer), training.valid_uuid(jsonb), training.valid_key(jsonb),
  training.valid_reps(jsonb), training.valid_load(jsonb), training.valid_technique(jsonb),
  training.valid_set(jsonb), training.valid_item(jsonb), training.valid_block(jsonb),
  training.valid_workout_content(jsonb), training.listed_tenants(), training.check_workout_limit(uuid),
  training.resolve_content(uuid, jsonb, uuid[], uuid[]),
  training.create_workout(uuid, text, text),
  training.save_workout(uuid, integer, text, text, text, text, smallint, text[], text, jsonb),
  training.copy_workout(uuid, uuid), training.set_workout_visibility(uuid, text),
  training.set_workout_deleted(uuid, boolean), training.get_workout(uuid),
  training.on_coach_role_granted(uuid, text, uuid, jsonb),
  training.on_coach_listing_changed(uuid, text, uuid, jsonb),
  training.on_relationship_changed(uuid, text, uuid, jsonb), training.purge_archived()
from public, anon, authenticated, service_role;

grant execute on function
  training.listed_tenants(),
  training.create_workout(uuid, text, text),
  training.save_workout(uuid, integer, text, text, text, text, smallint, text[], text, jsonb),
  training.copy_workout(uuid, uuid), training.set_workout_visibility(uuid, text),
  training.set_workout_deleted(uuid, boolean), training.get_workout(uuid)
to authenticated;

insert into ops.event_handlers (event_type, consumer, handler_function) values
  ('CoachListed',               'training', 'on_coach_listing_changed'),
  ('CoachUnlisted',             'training', 'on_coach_listing_changed'),
  ('AthleteJoinedRoster',       'training', 'on_relationship_changed'),
  ('CoachingRelationshipEnded', 'training', 'on_relationship_changed')
on conflict (event_type, consumer) do update set handler_function = excluded.handler_function;
