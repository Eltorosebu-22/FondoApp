-- =============================================================================
-- Migración 7: delivery, parte 2 (resultados y 1RM)
--
-- Idempotente. Escrituras solo por RPC, lecturas con RLS, anon sin acceso.
--
-- Los registros son del atleta y no dependen de la asignación: guardan su propio título y
-- nombres de ejercicio, sin la rutina, videos ni notas del coach (ADR-048, ADR-049).
-- El coach solo ve lo hecho con él en la relación actual (`shared`). El 1RM es del atleta
-- y lo ven todos sus coaches actuales.
--
-- Fuera de esta migración, a propósito: el análisis del coach (`athlete_week_stats`),
-- rutinas públicas de la vitrina y el archivado a 12 meses.
-- =============================================================================


-- =============================================================================
-- TRAINING: contrato para delivery. Sin grants: solo lo llaman funciones del servidor.
-- =============================================================================

-- base_exercise_id: el ejercicio de Afondo del que se copió, o él mismo.
create or replace function training.exercise_ref(
  p_exercise_id uuid, out tenant_id uuid, out name text, out base_exercise_id uuid
)
language sql stable security definer set search_path = '' as $$
  select e.tenant_id, e.name, coalesce(e.source_exercise_id, e.id)
  from training.exercises e where e.id = p_exercise_id;
$$;

-- {"quadriceps":3,"glutes":1}: zonas del mapa corporal con intensidad de 1 a 3.
create or replace function training.valid_felt(v jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(case when jsonb_typeof(v) <> 'object' then false else not exists (
    select 1 from jsonb_each(v) e where not training.valid_num(e.value, 1, 3)
      or not exists (select 1 from training.body_regions r where r.code = e.key)) end, false);
$$;

revoke all on function training.exercise_ref(uuid), training.valid_felt(jsonb)
from public, anon, authenticated, service_role;


-- =============================================================================
-- Tablas
-- =============================================================================

create table if not exists delivery.workout_logs (
  id              uuid        primary key,
  athlete_user_id uuid        not null,
  tenant_id       uuid,
  assignment_id   uuid        references delivery.assignments (id) on delete set null,
  shared          boolean     not null default false,
  title           text        not null check (char_length(title) between 1 and 120),
  discipline_code text,
  started_at      timestamptz not null,
  completed_at    timestamptz not null check (completed_at >= started_at),
  editable_until  timestamptz not null,
  duration_s      integer     not null check (duration_s between 0 and 86400),
  tracking        text        not null check (tracking in ('sets', 'guided', 'mixed')),
  rpe             smallint    check (rpe between 1 and 10),
  notes           text        check (char_length(notes) <= 1000),
  items_total     smallint    not null,
  items           jsonb       not null default '[]'::jsonb,
  scores          jsonb       not null default '[]'::jsonb,
  felt            jsonb       not null default '{}'::jsonb,
  region_sets     jsonb       not null default '{}'::jsonb,
  version         integer     not null default 1,
  payload_hash    text        not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint workout_logs_shared_has_tenant check (not shared or tenant_id is not null)
);
comment on column delivery.workout_logs.tenant_id is 'Coach con quien la hizo. null: se sincronizó cuando la asignación ya no existía.';
comment on column delivery.workout_logs.shared is 'El coach la ve. Al terminar la relación pasa a false y no regresa (ADR-049).';
comment on column delivery.workout_logs.items is 'Solo los ejercicios hechos: key, name, exercise_id. Sin lo que pidió el coach.';
comment on column delivery.workout_logs.region_sets is 'Series por zona del cuerpo (músculos principales), calculadas al guardar.';
create unique index if not exists workout_logs_assignment_idx
  on delivery.workout_logs (assignment_id) where assignment_id is not null;
create index if not exists workout_logs_athlete_idx on delivery.workout_logs (athlete_user_id, completed_at desc);
create index if not exists workout_logs_tenant_idx
  on delivery.workout_logs (tenant_id, athlete_user_id, completed_at desc) where shared;

create table if not exists delivery.set_results (
  log_id          uuid        not null references delivery.workout_logs (id) on delete cascade,
  item_key        text        not null,
  set_no          smallint    not null,
  segment_no      smallint    not null default 1,
  athlete_user_id uuid        not null,
  exercise_id     uuid,
  completed_at    timestamptz not null,
  reps            integer,
  load_g          integer,
  weight_mode     text        check (weight_mode in ('total', 'per_hand', 'added', 'assisted')),
  load_level      smallint,
  rir             smallint,
  distance_m      integer,
  duration_ms     integer,
  calories        integer,
  primary key (log_id, item_key, set_no, segment_no)
);
comment on column delivery.set_results.segment_no is 'Grupo de cluster o bajada de drop set. 1 si no aplica.';
comment on column delivery.set_results.load_level is 'Banda (1 a 5) o nivel de máquina (1 a 100).';
create index if not exists set_results_exercise_idx
  on delivery.set_results (athlete_user_id, exercise_id, completed_at desc) where exercise_id is not null;

-- Solo se agregan filas; el vigente es el más reciente (ADR-031).
create table if not exists delivery.athlete_maxes (
  id               uuid        primary key,
  athlete_user_id  uuid        not null,
  exercise_id      uuid        not null,
  base_exercise_id uuid        not null,
  exercise_name    text        not null,
  load_g           integer     not null check (load_g between 1000 and 1000000),
  tenant_id        uuid,
  recorded_by      uuid        not null,
  recorded_at      timestamptz not null default now()
);
comment on column delivery.athlete_maxes.tenant_id is 'El coach que lo puso. null si lo puso el atleta.';
create index if not exists athlete_maxes_athlete_idx
  on delivery.athlete_maxes (athlete_user_id, exercise_id, recorded_at desc);


-- =============================================================================
-- RLS
-- =============================================================================

alter table delivery.workout_logs  enable row level security;
alter table delivery.set_results   enable row level security;
alter table delivery.athlete_maxes enable row level security;  -- sin policies: se lee por list_athlete_maxes()
revoke all on delivery.workout_logs, delivery.set_results, delivery.athlete_maxes
from public, anon, authenticated, service_role;
grant select on delivery.workout_logs, delivery.set_results to authenticated;

-- El atleta ve los suyos siempre: activo, congelado o sin coach.
drop policy if exists workout_logs_select on delivery.workout_logs;
create policy workout_logs_select on delivery.workout_logs
  for select to authenticated using (
    athlete_user_id = (select auth.uid())
    or (shared and (tenant_id, athlete_user_id) in (
      select a.tenant_id, a.athlete_user_id from delivery.athlete_access a
      join delivery.coaches c on c.tenant_id = a.tenant_id
      where c.coach_user_id = (select auth.uid()) and a.status <> 'ended')));

-- Se apoya en la policy de workout_logs: sin registro visible, no hay series.
drop policy if exists set_results_select on delivery.set_results;
create policy set_results_select on delivery.set_results
  for select to authenticated using (
    athlete_user_id = (select auth.uid())
    or exists (select 1 from delivery.workout_logs l where l.id = log_id));


-- =============================================================================
-- Validación
-- =============================================================================

create or replace function delivery.valid_set_result(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(v) <> 'object' then false else
    training.valid_key(v -> 'item_key') and training.valid_num(v -> 'set_no', 1, 100)
    and not exists (select 1 from jsonb_each(v) e where not case e.key
      when 'item_key'    then true
      when 'set_no'      then true
      when 'segment_no'  then training.valid_num(e.value, 1, 20)
      when 'exercise_id' then training.valid_uuid(e.value)
      when 'reps'        then training.valid_num(e.value, 0, 10000)
      when 'load_g'      then training.valid_num(e.value, 0, 1000000)
      when 'weight_mode' then coalesce(e.value #>> '{}' in ('total', 'per_hand', 'added', 'assisted'), false)
      when 'load_level'  then training.valid_num(e.value, 1, 100)
      when 'rir'         then training.valid_num(e.value, 0, 10)
      when 'distance_m'  then training.valid_num(e.value, 0, 500000)
      when 'duration_ms' then training.valid_num(e.value, 0, 86400000)
      when 'calories'    then training.valid_num(e.value, 0, 10000)
      else false end) end, false);
$$;

-- Marca de un bloque: rondas del AMRAP, tiempo del For Time.
create or replace function delivery.valid_score(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(v) <> 'object' then false else
    training.valid_key(v -> 'block_key')
    and (v ? 'rounds' or v ? 'reps' or v ? 'duration_ms')
    and not exists (select 1 from jsonb_each(v) e where not case e.key
      when 'block_key'   then true
      when 'name'        then training.valid_text(e.value, 60)
      when 'rounds'      then training.valid_num(e.value, 0, 1000)
      when 'reps'        then training.valid_num(e.value, 0, 10000)
      when 'duration_ms' then training.valid_num(e.value, 0, 86400000)
      else false end) end, false);
$$;

-- `title`, `discipline_code` e `items` son la copia del teléfono: solo se usan si la
-- asignación ya no existe. Las fechas se revisan en el RPC.
create or replace function delivery.valid_log(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case
    when jsonb_typeof(v) <> 'object' or octet_length(v::text) > 200000
      or exists (select 1 from unnest(array['sets', 'completed_items', 'items', 'scores']) k
                 where v ? k and jsonb_typeof(v -> k) <> 'array') then false
    when jsonb_array_length(coalesce(v -> 'sets', '[]')) > 500
      or jsonb_array_length(coalesce(v -> 'completed_items', '[]')) > 800
      or jsonb_array_length(coalesce(v -> 'items', '[]')) > 800
      or jsonb_array_length(coalesce(v -> 'scores', '[]')) > 20 then false
    else training.valid_uuid(v -> 'id')
      and training.valid_text(v -> 'title', 120)
      and training.valid_num(v -> 'duration_s', 0, 86400)
      and coalesce(v ->> 'tracking' in ('sets', 'guided', 'mixed'), false)
      and not exists (select 1 from jsonb_each(v) e where not case e.key
        when 'id'              then true
        when 'title'           then true
        when 'duration_s'      then true
        when 'tracking'        then true
        when 'started_at'      then jsonb_typeof(e.value) = 'string'
        when 'completed_at'    then jsonb_typeof(e.value) = 'string'
        when 'assignment_id'   then training.valid_uuid(e.value)
        when 'snapshot_id'     then training.valid_uuid(e.value)
        when 'discipline_code' then coalesce(e.value #>> '{}' ~ '^[a-z_]{1,40}$', false)
        when 'rpe'             then training.valid_num(e.value, 1, 10)
        when 'notes'           then training.valid_text(e.value, 1000)
        when 'felt'            then jsonb_typeof(e.value) = 'object'
        when 'completed_items' then not exists (select 1 from jsonb_array_elements(e.value) x where not training.valid_key(x))
        when 'sets'            then not exists (select 1 from jsonb_array_elements(e.value) x where not delivery.valid_set_result(x))
        when 'scores'          then not exists (select 1 from jsonb_array_elements(e.value) x where not delivery.valid_score(x))
        when 'items'           then not exists (select 1 from jsonb_array_elements(e.value) x where not coalesce(
          x - 'key' - 'name' - 'exercise_id' = '{}'::jsonb and training.valid_key(x -> 'key')
          and training.valid_text(x -> 'name', 120)
          and (not x ? 'exercise_id' or training.valid_uuid(x -> 'exercise_id')), false))
        else false end)
      and not exists (select 1 from jsonb_array_elements(coalesce(v -> 'sets', '[]')) s
        group by s ->> 'item_key', s ->> 'set_no', coalesce(s ->> 'segment_no', '1') having count(*) > 1)
      and not exists (select 1 from jsonb_array_elements(coalesce(v -> 'scores', '[]')) s
        group by s ->> 'block_key' having count(*) > 1)
      and not exists (select 1 from jsonb_array_elements(coalesce(v -> 'items', '[]')) s
        group by s ->> 'key' having count(*) > 1)
    end, false);
$$;


-- =============================================================================
-- RPC
-- =============================================================================

-- Guarda o edita un registro completo. Sirve sin señal: el id lo genera la app y reenviar
-- lo mismo no duplica. p_expected_version: 0 la primera vez; al editar, la que se tenía.
-- Devuelve la versión nueva.
--
-- Si la asignación ya no existe (terminó la relación antes de volver la señal), el registro
-- se guarda igual, solo para el atleta. Sin coach no se anota nada nuevo: solo entra lo que
-- hizo antes de que terminara la relación.
create or replace function delivery.save_workout_log(p_log jsonb, p_expected_version integer default 0)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_user      uuid := auth.uid();
  v_id        uuid;
  v_hash      text;
  v_old       delivery.workout_logs;
  v_asg       delivery.assignments;
  v_data      jsonb;
  v_snapshot  uuid;
  v_started   timestamptz;
  v_completed timestamptz;
  v_source    jsonb;     -- ejercicios de la rutina: key, name, exercise_id, alternative, sets
  v_done      text[];
  v_items     jsonb;
  v_scores    jsonb;
  v_regions   jsonb;
  v_version   integer;
begin
  if v_user is null or not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not delivery.valid_log(p_log) or not training.valid_felt(coalesce(p_log -> 'felt', '{}')) then
    raise exception 'El registro no es válido' using errcode = '22023';
  end if;
  v_id := (p_log ->> 'id')::uuid;
  v_hash := encode(sha256(convert_to(p_log::text, 'UTF8')), 'hex');

  -- Los envíos de un mismo atleta se forman: dos teléfonos no se enciman.
  perform pg_advisory_xact_lock(hashtextextended('delivery.logs:' || v_user::text, 0));

  select * into v_old from delivery.workout_logs where id = v_id for update;
  if v_old.id is not null then
    if v_old.athlete_user_id <> v_user then
      raise exception 'Id inválido' using errcode = '22023';
    end if;
    if v_old.payload_hash = v_hash then return v_old.version; end if;  -- reintento
    if p_expected_version is distinct from v_old.version then
      raise exception 'El registro cambió en otro dispositivo' using errcode = 'PT409';
    end if;
    if now() > v_old.editable_until then
      raise exception 'Ya pasaron los 7 días para editarlo' using errcode = '22023';
    end if;
    v_started := v_old.started_at;      -- las fechas no cambian: no se puede alargar el plazo
    v_completed := v_old.completed_at;
    select * into v_asg from delivery.assignments where id = v_old.assignment_id for update;
    v_snapshot := v_asg.snapshot_id;
  else
    if p_expected_version is distinct from 0 then
      raise exception 'El registro ya no existe' using errcode = 'P0002';
    end if;
    if not ops.check_rate_limit('delivery.save_log:' || v_user::text, 100, 3600) then
      raise exception 'Demasiados registros. Intenta más tarde' using errcode = '54000';
    end if;
    begin
      v_completed := least((p_log ->> 'completed_at')::timestamptz, now());
      v_started := least((p_log ->> 'started_at')::timestamptz, v_completed);
    exception when data_exception then
      raise exception 'Fecha inválida' using errcode = '22023';
    end;
    if p_log ->> 'completed_at' is null or p_log ->> 'started_at' is null
       or v_completed < now() - interval '1 year' or v_started < v_completed - interval '2 days' then
      raise exception 'Fecha inválida' using errcode = '22023';
    end if;

    select * into v_asg from delivery.assignments where id = (p_log ->> 'assignment_id')::uuid for update;
    if v_asg.id is not null then
      if v_asg.athlete_user_id <> v_user then
        raise exception 'No autorizado' using errcode = '42501';
      end if;
      if v_asg.status = 'completed' then
        raise exception 'Esa rutina ya tiene resultados' using errcode = '23505';
      end if;
      -- Vale la copia que el atleta tuvo en pantalla, también si se quitó o congeló mientras.
      v_snapshot := (p_log ->> 'snapshot_id')::uuid;
      if v_snapshot is null or (v_snapshot <> v_asg.snapshot_id and v_snapshot <> all (v_asg.previous_snapshot_ids)) then
        raise exception 'Actualiza la rutina antes de guardar' using errcode = 'PT409';
      end if;
    elsif not p_log ? 'assignment_id' or not exists (
        select 1 from delivery.athlete_access a where a.athlete_user_id = v_user
          and (a.status <> 'ended' or a.updated_at >= v_completed)) then
      raise exception 'Podrás anotar cuando entrenes con un coach' using errcode = '42501';
    end if;
  end if;

  if v_asg.id is not null then
    select data into v_data from delivery.snapshots where id = v_snapshot;
    if v_data is null then
      raise exception 'Actualiza la rutina antes de guardar' using errcode = 'PT409';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object(
        'key', i ->> 'key', 'name', coalesce(x ->> 'name', b ->> 'name'), 'exercise_id', i -> 'exercise_id',
        'alternative_id', i -> 'alternative_exercise_id',
        'sets', case when jsonb_typeof(i -> 'set_list') = 'array' then jsonb_array_length(i -> 'set_list')
          when jsonb_typeof(i -> 'sets') = 'number' then (i ->> 'sets')::integer
          else coalesce((i #>> '{sets,min}')::integer, 1) end) order by bn, n), '[]'::jsonb)
      into v_source
    from jsonb_array_elements(v_data #> '{content,blocks}') with ordinality bs(b, bn)
    cross join lateral jsonb_array_elements(b -> 'items') with ordinality its(i, n)
    left join lateral (select x from jsonb_array_elements(v_data -> 'exercises') x
                       where x ->> 'id' = i ->> 'exercise_id') e on true;
  else
    v_source := coalesce(p_log -> 'items', '[]');
  end if;

  v_done := array(
    select x #>> '{}' from jsonb_array_elements(coalesce(p_log -> 'completed_items', '[]')) x
    union select s ->> 'item_key' from jsonb_array_elements(coalesce(p_log -> 'sets', '[]')) s);
  if exists (select 1 from unnest(v_done) d
      where not exists (select 1 from jsonb_array_elements(v_source) s where s ->> 'key' = d))
     or (v_data is not null and (
       exists (select 1 from jsonb_array_elements(coalesce(p_log -> 'scores', '[]')) s where not exists (
         select 1 from jsonb_array_elements(v_data #> '{content,blocks}') b where b ->> 'key' = s ->> 'block_key'))
       or exists (select 1 from jsonb_array_elements(coalesce(p_log -> 'sets', '[]')) s
         join jsonb_array_elements(v_source) i on i ->> 'key' = s ->> 'item_key'
         where s ? 'exercise_id' and s ->> 'exercise_id' is distinct from i ->> 'exercise_id'
           and s ->> 'exercise_id' is distinct from i ->> 'alternative_id'))) then
    raise exception 'El registro no corresponde a la rutina' using errcode = '22023';
  end if;

  -- Solo lo hecho, con el ejercicio que de verdad hizo (puede ser el alternativo). Si no
  -- anotó series, cuentan las que pedía la rutina.
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('key', i ->> 'key',
      'exercise_id', coalesce(r.exercise_id, i ->> 'exercise_id'), 'name', coalesce(x.x ->> 'name', i ->> 'name'),
      'sets', coalesce(r.done, (i ->> 'sets')::integer), 'muscles', x.x -> 'muscles')) order by n), '[]'::jsonb)
    into v_items
  from jsonb_array_elements(v_source) with ordinality t(i, n)
  left join lateral (
    select nullif(count(distinct s ->> 'set_no'), 0)::integer as done, max(s ->> 'exercise_id') as exercise_id
    from jsonb_array_elements(coalesce(p_log -> 'sets', '[]')) s where s ->> 'item_key' = i ->> 'key') r on true
  left join lateral (
    select e as x from jsonb_array_elements(v_data -> 'exercises') e
    where e ->> 'id' = coalesce(r.exercise_id, i ->> 'exercise_id')) x on true
  where i ->> 'key' = any (v_done);

  select coalesce(jsonb_object_agg(region, total), '{}'::jsonb) into v_regions from (
    select region, sum(sets) as total from (
      select distinct i ->> 'key' as key, (i ->> 'sets')::integer as sets, m ->> 'region_code' as region
      from jsonb_array_elements(v_items) i cross join lateral jsonb_array_elements(i -> 'muscles') m
      where m ->> 'role' = 'primary') d group by region) g;
  v_items := (select coalesce(jsonb_agg(i - 'sets' - 'muscles' order by n), '[]'::jsonb)
              from jsonb_array_elements(v_items) with ordinality t(i, n));

  v_scores := coalesce(p_log -> 'scores', '[]');
  if v_data is not null then
    select coalesce(jsonb_agg(s || jsonb_build_object('name', b ->> 'name') order by n), '[]'::jsonb) into v_scores
    from jsonb_array_elements(v_scores) with ordinality t(s, n)
    join jsonb_array_elements(v_data #> '{content,blocks}') b on b ->> 'key' = s ->> 'block_key';
  end if;

  insert into delivery.workout_logs as l (id, athlete_user_id, tenant_id, assignment_id, shared, title,
    discipline_code, started_at, completed_at, editable_until, duration_s, tracking, rpe, notes,
    items_total, items, scores, felt, region_sets, payload_hash)
  values (v_id, v_user, v_asg.tenant_id, v_asg.id, v_asg.id is not null,
    coalesce(nullif(btrim(coalesce(v_data ->> 'title', p_log ->> 'title')), ''), 'Rutina'), coalesce(v_data ->> 'discipline_code', p_log ->> 'discipline_code'),
    v_started, v_completed, v_completed + interval '7 days', (p_log ->> 'duration_s')::integer,
    p_log ->> 'tracking', (p_log ->> 'rpe')::smallint, p_log ->> 'notes',
    jsonb_array_length(v_source), v_items, v_scores, coalesce(p_log -> 'felt', '{}'), v_regions, v_hash)
  on conflict (id) do update set
    duration_s = excluded.duration_s, tracking = excluded.tracking, rpe = excluded.rpe, notes = excluded.notes,
    items = excluded.items, scores = excluded.scores, felt = excluded.felt,
    -- Sin asignación ya no se sabe qué músculos eran: se queda lo calculado.
    region_sets = case when v_data is null then l.region_sets else excluded.region_sets end,
    items_total = case when v_data is null then greatest(l.items_total, excluded.items_total) else excluded.items_total end,
    payload_hash = excluded.payload_hash, version = l.version + 1, updated_at = now()
  returning version into v_version;

  delete from delivery.set_results where log_id = v_id;
  insert into delivery.set_results (log_id, item_key, set_no, segment_no, athlete_user_id, exercise_id, completed_at,
    reps, load_g, weight_mode, load_level, rir, distance_m, duration_ms, calories)
  select v_id, s.item_key, s.set_no, coalesce(s.segment_no, 1), v_user,
    coalesce(s.exercise_id, (i ->> 'exercise_id')::uuid), v_completed,
    s.reps, s.load_g, s.weight_mode, s.load_level, s.rir, s.distance_m, s.duration_ms, s.calories
  from jsonb_to_recordset(coalesce(p_log -> 'sets', '[]')) as s(item_key text, set_no smallint, segment_no smallint,
    exercise_id uuid, reps integer, load_g integer, weight_mode text, load_level smallint, rir smallint,
    distance_m integer, duration_ms integer, calories integer)
  join jsonb_array_elements(v_source) i on i ->> 'key' = s.item_key;

  if v_old.id is null and v_asg.id is not null then
    update delivery.assignments set
      status = 'completed', started_at = coalesce(started_at, v_started), completed_at = v_completed,
      snapshot_id = v_snapshot, previous_snapshot_ids = '{}', title = v_data ->> 'title',
      est_duration_min = (v_data ->> 'est_duration_min')::smallint, updated_at = now()
    where id = v_asg.id;
  end if;

  if v_asg.id is not null then
    insert into delivery.outbox (event_type, tenant_id, payload)
    values (case when v_old.id is null then 'WorkoutCompleted' else 'WorkoutLogEdited' end, v_asg.tenant_id,
      jsonb_build_object('tenant_id', v_asg.tenant_id, 'athlete_user_id', v_user, 'log_id', v_id,
        'assignment_id', v_asg.id, 'version', v_version));
  end if;
  return v_version;
end;
$$;

-- Borra un registro dentro de los mismos 7 días. La rutina vuelve a quedar pendiente.
create or replace function delivery.delete_workout_log(p_log_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row delivery.workout_logs;
begin
  if auth.uid() is null or not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('delivery.logs:' || auth.uid()::text, 0));
  select * into v_row from delivery.workout_logs where id = p_log_id for update;
  if not found then return; end if;  -- reintento
  if v_row.athlete_user_id <> auth.uid() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if now() > v_row.editable_until then
    raise exception 'Ya pasaron los 7 días para borrarlo' using errcode = '22023';
  end if;

  update delivery.assignments set status = 'scheduled', started_at = null, completed_at = null, updated_at = now()
  where id = v_row.assignment_id;
  delete from delivery.workout_logs where id = p_log_id;

  if v_row.assignment_id is not null then
    insert into delivery.outbox (event_type, tenant_id, payload)
    values ('WorkoutLogDeleted', v_row.tenant_id, jsonb_build_object('tenant_id', v_row.tenant_id,
      'athlete_user_id', v_row.athlete_user_id, 'log_id', p_log_id, 'assignment_id', v_row.assignment_id));
  end if;
end;
$$;

-- Guarda un 1RM. Sin p_athlete_user_id es el propio (hay que tener coach); con él, lo pone su coach.
-- Pasar el máximo de un coach a otro es esto mismo: la app propone y la persona confirma.
create or replace function delivery.record_max(
  p_id uuid, p_exercise_id uuid, p_load_g integer, p_athlete_user_id uuid default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_athlete uuid := coalesce(p_athlete_user_id, auth.uid());
  v_self    boolean := coalesce(p_athlete_user_id, auth.uid()) = auth.uid();
  v_tenant  uuid;
  v_owner   uuid;
  v_name    text;
  v_base    uuid;
  v_old     delivery.athlete_maxes;
begin
  if auth.uid() is null or not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not v_self then
    v_tenant := identity.my_tenant_id();
    perform 1 from delivery.athlete_access a
    where a.tenant_id = v_tenant and a.athlete_user_id = v_athlete and a.status = 'active' for share;
    if not found then
      raise exception 'No autorizado' using errcode = '42501';
    end if;
  elsif not exists (select 1 from delivery.athlete_access a
      where a.athlete_user_id = v_athlete and a.status <> 'ended') then
    raise exception 'Podrás anotar cuando entrenes con un coach' using errcode = '42501';
  end if;
  if p_id is null or p_load_g is null or p_load_g not between 1000 and 1000000 then
    raise exception 'El máximo debe ser de 1 a 1000 kg' using errcode = '22023';
  end if;

  select * into v_old from delivery.athlete_maxes where id = p_id;
  if found then
    if v_old.athlete_user_id = v_athlete and v_old.recorded_by = auth.uid()
       and v_old.exercise_id = p_exercise_id and v_old.load_g = p_load_g then return; end if;  -- reintento
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  if not ops.check_rate_limit('delivery.record_max:' || auth.uid()::text, 200, 3600) then
    raise exception 'Demasiados cambios. Intenta más tarde' using errcode = '54000';
  end if;

  -- De Afondo, del coach, o (el atleta) de un coach actual o de uno que ya tenía anotado.
  select r.tenant_id, r.name, r.base_exercise_id into v_owner, v_name, v_base from training.exercise_ref(p_exercise_id) r;
  if v_name is not null and v_owner is not null and v_owner is distinct from v_tenant and not (v_self and exists (
      select 1 from delivery.athlete_access a where a.athlete_user_id = v_athlete
        and a.tenant_id = v_owner and a.status <> 'ended')) then
    v_name := null;
  end if;
  if v_name is null and v_self then
    select m.exercise_name, m.base_exercise_id into v_name, v_base from delivery.athlete_maxes m
    where m.athlete_user_id = v_athlete and m.exercise_id = p_exercise_id order by m.recorded_at desc limit 1;
  end if;
  if v_name is null then
    raise exception 'El ejercicio no existe' using errcode = 'P0002';
  end if;

  insert into delivery.athlete_maxes (id, athlete_user_id, exercise_id, base_exercise_id, exercise_name, load_g, tenant_id, recorded_by)
  values (p_id, v_athlete, p_exercise_id, v_base, v_name, p_load_g, v_tenant, auth.uid());

  insert into delivery.outbox (event_type, tenant_id, payload)
  values ('AthleteMaxRecorded', v_tenant, jsonb_build_object('tenant_id', v_tenant,
    'athlete_user_id', v_athlete, 'exercise_id', p_exercise_id, 'max_id', p_id));
end;
$$;

-- Los 1RM de un atleta, con su historial. Los ven él y sus coaches actuales. `tenant_id`
-- (quién lo puso) solo sale para el atleta o para ese mismo coach: uno no se entera del otro.
create or replace function delivery.list_athlete_maxes(p_athlete_user_id uuid default null)
returns table (id uuid, exercise_id uuid, base_exercise_id uuid, exercise_name text, load_g integer,
  by_athlete boolean, tenant_id uuid, recorded_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_athlete uuid := coalesce(p_athlete_user_id, auth.uid());
  v_tenant  uuid := identity.my_tenant_id();
begin
  if auth.uid() is null or not identity.is_active_user() or (v_athlete <> auth.uid() and not exists (
      select 1 from delivery.athlete_access a where a.tenant_id = v_tenant
        and a.athlete_user_id = v_athlete and a.status <> 'ended')) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
    select m.id, m.exercise_id, m.base_exercise_id, m.exercise_name, m.load_g, m.recorded_by = v_athlete,
      case when v_athlete = auth.uid() or m.tenant_id = v_tenant then m.tenant_id end, m.recorded_at
    from delivery.athlete_maxes m where m.athlete_user_id = v_athlete
    order by m.recorded_at desc, m.id limit 1000;
end;
$$;


-- =============================================================================
-- Eventos
-- =============================================================================

-- Reemplaza la de la migración 6: además, el coach deja de ver los registros. No regresan
-- si el atleta vuelve. Primero se borran las asignaciones: espera a un guardado en curso y
-- así el siguiente paso también alcanza a ese registro.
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
    update delivery.workout_logs set shared = false, updated_at = now()
    where tenant_id = p_tenant_id and athlete_user_id = v_athlete and shared;
  end if;
end;
$$;

revoke all on function
  delivery.valid_set_result(jsonb), delivery.valid_score(jsonb), delivery.valid_log(jsonb),
  delivery.save_workout_log(jsonb, integer), delivery.delete_workout_log(uuid),
  delivery.record_max(uuid, uuid, integer, uuid), delivery.list_athlete_maxes(uuid),
  delivery.on_relationship_changed(uuid, text, uuid, jsonb)
from public, anon, authenticated, service_role;
grant execute on function
  delivery.save_workout_log(jsonb, integer), delivery.delete_workout_log(uuid),
  delivery.record_max(uuid, uuid, integer, uuid), delivery.list_athlete_maxes(uuid)
to authenticated;
