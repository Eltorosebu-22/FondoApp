-- =============================================================================
-- Migración 4: training, parte 1 (catálogo)
--
-- Idempotente. Escrituras solo por RPC, lecturas con RLS, anon sin acceso.
-- tenant_id null = de Afondo (lo edita solo el admin); con valor = del coach.
--
-- Un ejercicio dice QUÉ es. Series, reps, kilos y tiempos van en la rutina (ADR-046).
--
-- Fuera de esta migración, a propósito:
--   * Rutinas (`workouts`): siguiente migración de training.
--   * Ejercicios de Afondo: se cargan después, con los videos de la marca.
-- =============================================================================

create schema if not exists training;
revoke all on schema training from public, anon;
grant usage on schema training to authenticated;


-- =============================================================================
-- Validaciones
-- =============================================================================

-- Solo YouTube y Vimeo (ADR-020).
create or replace function training.valid_video_url(p_url text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select char_length(p_url) <= 300 and p_url ~
    '^https://((www\.|m\.)?youtube\.com/(watch\?v=|shorts/)[A-Za-z0-9_-]+|youtu\.be/[A-Za-z0-9_-]+|(www\.)?vimeo\.com/[0-9]+|player\.vimeo\.com/video/[0-9]+)([?&/][^\s<>"]*)?$';
$$;

-- Cada tipo de bloque acepta solo sus parámetros, como enteros. Tiempos en ms.
create or replace function training.valid_format_parameters(p_base_type text, p_params jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_params) <> 'object' then false else not exists (
    select 1 from jsonb_each(p_params) e
    where not (e.key = any (case p_base_type
        when 'sets'      then array['sets', 'group_size']
        when 'amrap'     then array['time_cap_ms']
        when 'emom'      then array['interval_ms', 'rounds']
        when 'for_time'  then array['rounds', 'time_cap_ms']
        when 'intervals' then array['rounds', 'work_ms', 'rest_ms']
        else array[]::text[] end))
      or jsonb_typeof(e.value) <> 'number'
      or (e.value #>> '{}') !~ '^[0-9]{1,8}$'
      or (e.value #>> '{}')::integer not between
           (case when e.key = 'rest_ms' then 0 else 1 end)
           and (case when e.key like '%\_ms' then 86400000 else 100 end)
  ) end;
$$;


-- =============================================================================
-- Tablas
-- =============================================================================

create table if not exists training.disciplines (
  code     text     primary key check (code ~ '^[a-z_]+$'),
  name     text     not null,
  position smallint not null
);

-- Zona del dibujo del cuerpo. code = id de la zona en el SVG (ADR-026, ADR-046).
create table if not exists training.body_regions (
  code     text     primary key check (code ~ '^[a-z_]+$'),
  name     text     not null,
  position smallint not null
);

create table if not exists training.muscles (
  code        text     primary key check (code ~ '^[a-z_]+$'),
  name        text     not null,
  region_code text     not null references training.body_regions (code),
  view        text     not null check (view in ('front', 'back')),
  position    smallint not null
);
create index if not exists muscles_region_idx on training.muscles (region_code);

create table if not exists training.exercise_groups (
  code     text     primary key check (code ~ '^[a-z_]+$'),
  name     text     not null,
  position smallint not null
);

-- Copia local de identity + preferencia de la biblioteca de Afondo.
create table if not exists training.coaches (
  tenant_id          uuid        primary key,
  coach_user_id      uuid        not null,
  use_afondo_library boolean     not null default true,
  updated_at         timestamptz not null default now()
);
create index if not exists coaches_user_idx on training.coaches (coach_user_id);

create table if not exists training.exercises (
  id                 uuid        primary key default gen_random_uuid(),
  tenant_id          uuid        references training.coaches (tenant_id) on delete cascade,
  name               text        not null check (char_length(name) between 1 and 120 and name = btrim(name)),
  group_code         text        not null references training.exercise_groups (code),
  equipment          text[]      not null default '{}' check (cardinality(equipment) <= 10),
  video_url          text        check (training.valid_video_url(video_url)),
  technique_notes    text        check (char_length(technique_notes) <= 2000),
  source_exercise_id uuid        references training.exercises (id) on delete set null,
  archived_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
comment on column training.exercises.source_exercise_id is
  'De qué ejercicio de Afondo se copió. Permite juntar el progreso del atleta.';
create unique index if not exists exercises_name_idx
  on training.exercises (tenant_id, lower(name)) nulls not distinct where archived_at is null;
create index if not exists exercises_tenant_idx on training.exercises (tenant_id, name);
create index if not exists exercises_group_idx on training.exercises (group_code);
create index if not exists exercises_source_idx
  on training.exercises (source_exercise_id) where source_exercise_id is not null;

create table if not exists training.exercise_muscles (
  exercise_id uuid not null references training.exercises (id) on delete cascade,
  muscle_code text not null references training.muscles (code),
  role        text not null check (role in ('primary', 'secondary')),
  primary key (exercise_id, muscle_code)
);
create index if not exists exercise_muscles_muscle_idx on training.exercise_muscles (muscle_code);

-- base_type define cómo funciona el bloque; el formato le pone nombre y valores.
create table if not exists training.workout_formats (
  id          uuid        primary key default gen_random_uuid(),
  tenant_id   uuid        references training.coaches (tenant_id) on delete cascade,
  code        text        unique check (code ~ '^[a-z0-9_]+$'),
  name        text        not null check (char_length(name) between 1 and 60 and name = btrim(name)),
  category    text        not null check (category in ('traditional', 'functional', 'hybrid')),
  base_type   text        not null check (base_type in ('sets', 'amrap', 'emom', 'for_time', 'intervals', 'free')),
  parameters  jsonb       not null default '{}'::jsonb,
  position    smallint    not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint workout_formats_parameters check (training.valid_format_parameters(base_type, parameters)),
  constraint workout_formats_code_only_afondo check (code is null or tenant_id is null)
);
create unique index if not exists workout_formats_name_idx
  on training.workout_formats (tenant_id, lower(name)) nulls not distinct where archived_at is null;

-- Formatos de Afondo que el coach decidió no ocupar. Sin fila = lo ocupa.
create table if not exists training.hidden_formats (
  tenant_id uuid not null references training.coaches (tenant_id) on delete cascade,
  format_id uuid not null references training.workout_formats (id) on delete cascade,
  primary key (tenant_id, format_id)
);
create index if not exists hidden_formats_format_idx on training.hidden_formats (format_id);

create table if not exists training.outbox (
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
create index if not exists outbox_pending_idx on training.outbox (created_at) where status = 'pending';

create table if not exists training.inbox (
  event_id    uuid        primary key,
  event_type  text        not null,
  received_at timestamptz not null default now()
);


-- =============================================================================
-- Datos de Afondo
-- =============================================================================

insert into training.disciplines (code, name, position) values
  ('strength', 'Fuerza', 1), ('running', 'Carrera', 2), ('hybrid', 'Híbrido', 3),
  ('mobility', 'Movilidad', 4), ('functional', 'Funcional', 5)
on conflict (code) do update set name = excluded.name, position = excluded.position;

-- Las primeras 11 ya están en el dibujo; las últimas 4 faltan de dibujar.
insert into training.body_regions (code, name, position) values
  ('chest', 'Pecho', 1), ('shoulders', 'Hombros', 2), ('trapezius', 'Trapecio', 3),
  ('back', 'Espalda', 4), ('biceps', 'Bíceps', 5), ('triceps', 'Tríceps', 6),
  ('abs', 'Abdomen', 7), ('glutes', 'Glúteos', 8), ('quadriceps', 'Cuádriceps', 9),
  ('hamstrings', 'Isquios', 10), ('calves', 'Pantorrillas', 11),
  ('neck', 'Cuello', 12), ('forearms', 'Antebrazos', 13), ('hips', 'Cadera', 14), ('shins', 'Espinillas', 15)
on conflict (code) do update set name = excluded.name, position = excluded.position;

insert into training.muscles (code, name, region_code, view, position) values
  ('upper_chest',       'Pectoral superior',          'chest',      'front', 1),
  ('mid_chest',         'Pectoral medio',             'chest',      'front', 2),
  ('lower_chest',       'Pectoral inferior',          'chest',      'front', 3),
  ('serratus',          'Serrato anterior',           'chest',      'front', 4),
  ('front_delt',        'Deltoides anterior',         'shoulders',  'front', 5),
  ('side_delt',         'Deltoides lateral',          'shoulders',  'front', 6),
  ('rear_delt',         'Deltoides posterior',        'shoulders',  'back',  7),
  ('rotator_cuff',      'Manguito rotador',           'shoulders',  'back',  8),
  ('upper_traps',       'Trapecio superior',          'trapezius',  'back',  9),
  ('mid_traps',         'Trapecio medio',             'trapezius',  'back',  10),
  ('lower_traps',       'Trapecio inferior',          'trapezius',  'back',  11),
  ('lats',              'Dorsal ancho',               'back',       'back',  12),
  ('rhomboids',         'Romboides',                  'back',       'back',  13),
  ('teres_major',       'Redondo mayor',              'back',       'back',  14),
  ('lower_back',        'Espalda baja (erectores)',   'back',       'back',  15),
  ('biceps_brachii',    'Bíceps',                     'biceps',     'front', 16),
  ('brachialis',        'Braquial',                   'biceps',     'front', 17),
  ('triceps_long',      'Tríceps, cabeza larga',      'triceps',    'back',  18),
  ('triceps_lateral',   'Tríceps, cabeza lateral',    'triceps',    'back',  19),
  ('triceps_medial',    'Tríceps, cabeza medial',     'triceps',    'back',  20),
  ('brachioradialis',   'Braquiorradial',             'forearms',   'front', 21),
  ('forearm_flexors',   'Flexores del antebrazo',     'forearms',   'front', 22),
  ('forearm_extensors', 'Extensores del antebrazo',   'forearms',   'back',  23),
  ('rectus_abdominis',  'Recto abdominal',            'abs',        'front', 24),
  ('obliques',          'Oblicuos',                   'abs',        'front', 25),
  ('transverse_abs',    'Transverso abdominal',       'abs',        'front', 26),
  ('glute_max',         'Glúteo mayor',               'glutes',     'back',  27),
  ('glute_med',         'Glúteo medio',               'glutes',     'back',  28),
  ('glute_min',         'Glúteo menor',               'glutes',     'back',  29),
  ('hip_flexors',       'Flexores de cadera (psoas)', 'hips',       'front', 30),
  ('adductors',         'Aductores',                  'hips',       'front', 31),
  ('tensor_fasciae',    'Tensor de la fascia lata',   'hips',       'front', 32),
  ('rectus_femoris',    'Recto femoral',              'quadriceps', 'front', 33),
  ('vastus_lateralis',  'Vasto lateral',              'quadriceps', 'front', 34),
  ('vastus_medialis',   'Vasto medial',               'quadriceps', 'front', 35),
  ('vastus_intermedius','Vasto intermedio',           'quadriceps', 'front', 36),
  ('biceps_femoris',    'Bíceps femoral',             'hamstrings', 'back',  37),
  ('semitendinosus',    'Semitendinoso',              'hamstrings', 'back',  38),
  ('semimembranosus',   'Semimembranoso',             'hamstrings', 'back',  39),
  ('gastrocnemius',     'Gemelos',                    'calves',     'back',  40),
  ('soleus',            'Sóleo',                      'calves',     'back',  41),
  ('tibialis_anterior', 'Tibial anterior',            'shins',      'front', 42),
  ('neck_flexors',      'Cuello, parte de enfrente',  'neck',       'front', 43),
  ('neck_extensors',    'Cuello, parte de atrás',     'neck',       'back',  44)
on conflict (code) do update set name = excluded.name, region_code = excluded.region_code,
  view = excluded.view, position = excluded.position;

insert into training.exercise_groups (code, name, position) values
  ('legs', 'Pierna', 1), ('chest', 'Pecho', 2), ('back', 'Espalda', 3), ('shoulders', 'Hombros', 4),
  ('arms', 'Brazos', 5), ('core', 'Abdomen', 6), ('full_body', 'Completo', 7),
  ('cardio', 'Cardio', 8), ('mobility', 'Movilidad', 9)
on conflict (code) do update set name = excluded.name, position = excluded.position;

-- Solo inserta: si el admin cambia un formato, volver a correr esto no lo pisa.
insert into training.workout_formats (code, name, category, base_type, parameters, position) values
  ('sets_reps',        'Series y reps',            'traditional', 'sets',      '{}', 1),
  ('straight_sets',    'Series rectas',            'traditional', 'sets',      '{"group_size":1}', 2),
  ('super_set',        'Superserie',               'traditional', 'sets',      '{"group_size":2}', 3),
  ('tri_set',          'Triserie',                 'traditional', 'sets',      '{"group_size":3}', 4),
  ('giant_set',        'Serie gigante',            'traditional', 'sets',      '{"group_size":4}', 5),
  ('drop_set',         'Drop set',                 'traditional', 'sets',      '{}', 6),
  ('pyramid_sets',     'Series en pirámide',       'traditional', 'sets',      '{}', 7),
  ('tempo_sets',       'Tempo',                    'traditional', 'sets',      '{}', 8),
  ('eccentric',        'Excéntrico',               'traditional', 'sets',      '{}', 9),
  ('isometric',        'Isométrico',               'traditional', 'sets',      '{}', 10),
  ('free',             'Libre',                    'traditional', 'free',      '{}', 11),
  ('amrap',            'AMRAP',                    'functional',  'amrap',     '{"time_cap_ms":720000}', 12),
  ('emom',             'EMOM',                     'functional',  'emom',      '{"interval_ms":60000,"rounds":10}', 13),
  ('e2mom',            'E2MOM',                    'functional',  'emom',      '{"interval_ms":120000,"rounds":5}', 14),
  ('for_time',         'Por tiempo',               'functional',  'for_time',  '{}', 15),
  ('chipper',          'Chipper',                  'functional',  'for_time',  '{"rounds":1}', 16),
  ('tabata',           'Tabata',                   'functional',  'intervals', '{"rounds":8,"work_ms":20000,"rest_ms":10000}', 17),
  ('intervals',        'Intervalos',               'functional',  'intervals', '{}', 18),
  ('ladder',           'Escalera',                 'functional',  'for_time',  '{}', 19),
  ('pyramid',          'Pirámide',                 'functional',  'for_time',  '{}', 20),
  ('circuit',          'Circuito',                 'functional',  'for_time',  '{}', 21),
  ('team',             'En equipo',                'functional',  'free',      '{}', 22),
  ('stations',         'Estaciones',               'functional',  'intervals', '{}', 23),
  ('run_station',      'Carrera y estaciones',     'hybrid',      'intervals', '{}', 24),
  ('compromised_run',  'Carrera con fatiga',       'hybrid',      'for_time',  '{}', 25),
  ('race_sim',         'Simulación de carrera',    'hybrid',      'for_time',  '{}', 26),
  ('half_sim',         'Media simulación',         'hybrid',      'for_time',  '{}', 27),
  ('full_sim',         'Simulación completa',      'hybrid',      'for_time',  '{}', 28),
  ('station_intervals','Intervalos en estaciones', 'hybrid',      'intervals', '{}', 29),
  ('strength_cond',    'Fuerza y acondicionamiento','hybrid',     'free',      '{}', 30),
  ('engine',           'Motor',                    'hybrid',      'intervals', '{}', 31),
  ('aerobic_capacity', 'Capacidad aeróbica',       'hybrid',      'intervals', '{}', 32),
  ('mixed_modal',      'Modalidad mixta',          'hybrid',      'free',      '{}', 33),
  ('partner',          'En pareja',                'hybrid',      'free',      '{}', 34),
  ('doubles_team',     'Dobles o equipo',          'hybrid',      'for_time',  '{}', 35)
on conflict (code) do nothing;


-- =============================================================================
-- RLS
-- =============================================================================

alter table training.disciplines      enable row level security;
alter table training.body_regions     enable row level security;
alter table training.muscles          enable row level security;
alter table training.exercise_groups  enable row level security;
alter table training.coaches          enable row level security;
alter table training.exercises        enable row level security;
alter table training.exercise_muscles enable row level security;
alter table training.workout_formats  enable row level security;
alter table training.hidden_formats   enable row level security;
alter table training.outbox           enable row level security;  -- sin policies
alter table training.inbox            enable row level security;  -- sin policies

revoke all on all tables in schema training from public, anon, authenticated, service_role;
grant select on training.disciplines, training.body_regions, training.muscles,
  training.exercise_groups, training.coaches, training.exercises, training.exercise_muscles,
  training.workout_formats, training.hidden_formats to authenticated;

-- `true` intencional: listas de Afondo, iguales para todos y sin datos de nadie.
drop policy if exists disciplines_select on training.disciplines;
create policy disciplines_select on training.disciplines for select to authenticated using (true);
drop policy if exists body_regions_select on training.body_regions;
create policy body_regions_select on training.body_regions for select to authenticated using (true);
drop policy if exists muscles_select on training.muscles;
create policy muscles_select on training.muscles for select to authenticated using (true);
drop policy if exists exercise_groups_select on training.exercise_groups;
create policy exercise_groups_select on training.exercise_groups for select to authenticated using (true);

drop policy if exists coaches_select on training.coaches;
create policy coaches_select on training.coaches
  for select to authenticated using (coach_user_id = (select auth.uid()));

-- Los de Afondo los ve cualquiera con sesión; los propios, solo su coach.
drop policy if exists exercises_select on training.exercises;
create policy exercises_select on training.exercises
  for select to authenticated
  using (tenant_id is null or tenant_id in (
    select c.tenant_id from training.coaches c where c.coach_user_id = (select auth.uid())));

-- Se apoya en la policy de exercises: si no ves el ejercicio, no ves sus músculos.
drop policy if exists exercise_muscles_select on training.exercise_muscles;
create policy exercise_muscles_select on training.exercise_muscles
  for select to authenticated
  using (exists (select 1 from training.exercises e where e.id = exercise_id));

drop policy if exists workout_formats_select on training.workout_formats;
create policy workout_formats_select on training.workout_formats
  for select to authenticated
  using (tenant_id is null or tenant_id in (
    select c.tenant_id from training.coaches c where c.coach_user_id = (select auth.uid())));

drop policy if exists hidden_formats_select on training.hidden_formats;
create policy hidden_formats_select on training.hidden_formats
  for select to authenticated
  using (tenant_id in (
    select c.tenant_id from training.coaches c where c.coach_user_id = (select auth.uid())));


-- =============================================================================
-- Funciones internas
-- =============================================================================

create or replace function training.on_coach_role_granted(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into training.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;
  insert into training.coaches (tenant_id, coach_user_id)
  values (p_tenant_id, (p_payload ->> 'user_id')::uuid);
end;
$$;

-- Autoriza y dice dónde se crea: null = Afondo (solo admin), o el tenant del coach.
-- Bloquea la fila del coach para que los topes no se pasen con dos toques a la vez.
create or replace function training.creation_scope(p_for_afondo boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
begin
  if p_for_afondo then
    if not identity.is_admin() then
      raise exception 'No autorizado' using errcode = '42501';
    end if;
    return null;
  end if;
  v_tenant := identity.my_tenant_id();
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform 1 from training.coaches where tenant_id = v_tenant for update;
  if not found then
    raise exception 'Tu perfil de coach se está preparando' using errcode = 'P0002';
  end if;
  return v_tenant;
end;
$$;

create or replace function training.can_edit(p_owner_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_owner_tenant is null then identity.is_admin()
              else p_owner_tenant is not distinct from identity.my_tenant_id() end;
$$;

-- 500 en uso por coach. Los archivados no ocupan lugar, con un tope total de 2000
-- para que nadie llene la base creando y archivando. Afondo (null) no tiene tope.
create or replace function training.check_exercise_limit(p_tenant uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_active integer;
  v_total  integer;
begin
  if p_tenant is null then return; end if;
  perform 1 from training.coaches where tenant_id = p_tenant for update;
  select count(*) filter (where archived_at is null), count(*) into v_active, v_total
  from training.exercises where tenant_id = p_tenant;
  if v_active >= 500 or v_total >= 2000 then
    raise exception 'Llegaste al máximo de ejercicios' using errcode = '54000';
  end if;
end;
$$;

-- p_muscles: [{"code":"lats","role":"primary"}, ...]
create or replace function training.set_exercise_muscles(p_exercise_id uuid, p_muscles jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(p_muscles) <> 'array' or jsonb_array_length(p_muscles) > 44 then
    raise exception 'Músculos inválidos' using errcode = '22023';
  end if;
  delete from training.exercise_muscles where exercise_id = p_exercise_id;
  insert into training.exercise_muscles (exercise_id, muscle_code, role)
  select p_exercise_id, m ->> 'code', m ->> 'role' from jsonb_array_elements(p_muscles) m;
exception when foreign_key_violation or unique_violation or not_null_violation or check_violation then
  raise exception 'Músculos inválidos' using errcode = '22023';
end;
$$;


-- =============================================================================
-- RPC: ejercicios. Coach edita los suyos; admin, los de Afondo.
-- =============================================================================

create or replace function training.create_exercise(
  p_name            text,
  p_group_code      text,
  p_muscles         jsonb   default '[]'::jsonb,
  p_equipment       text[]  default '{}',
  p_video_url       text    default null,
  p_technique_notes text    default null,
  p_for_afondo      boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := training.creation_scope(coalesce(p_for_afondo, false));
  v_id     uuid;
begin
  perform training.check_exercise_limit(v_tenant);
  if exists (select 1 from unnest(p_equipment) q where q is null or char_length(btrim(q)) not between 1 and 40) then
    raise exception 'Material inválido' using errcode = '22023';
  end if;

  insert into training.exercises (tenant_id, name, group_code, equipment, video_url, technique_notes)
  values (v_tenant, btrim(p_name), p_group_code, coalesce(p_equipment, '{}'),
          nullif(btrim(p_video_url), ''), nullif(btrim(p_technique_notes), ''))
  returning id into v_id;
  perform training.set_exercise_muscles(v_id, coalesce(p_muscles, '[]'::jsonb));

  insert into training.outbox (event_type, tenant_id, payload)
  values ('ExerciseCreated', v_tenant, jsonb_build_object('exercise_id', v_id, 'tenant_id', v_tenant));
  return v_id;
exception when unique_violation then
  raise exception 'Ya tienes un ejercicio con ese nombre' using errcode = '23505';
end;
$$;

-- "Hacer mi versión": copia un ejercicio de Afondo a la biblioteca del coach.
create or replace function training.copy_exercise(p_exercise_id uuid, p_name text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := training.creation_scope(false);
  v_src    training.exercises;
  v_id     uuid;
begin
  select * into v_src from training.exercises
  where id = p_exercise_id and tenant_id is null and archived_at is null;
  if not found then
    raise exception 'El ejercicio no existe' using errcode = 'P0002';
  end if;
  perform training.check_exercise_limit(v_tenant);

  insert into training.exercises
    (tenant_id, name, group_code, equipment, video_url, technique_notes, source_exercise_id)
  values (v_tenant, coalesce(nullif(btrim(p_name), ''), v_src.name), v_src.group_code,
          v_src.equipment, v_src.video_url, v_src.technique_notes, v_src.id)
  returning id into v_id;
  insert into training.exercise_muscles (exercise_id, muscle_code, role)
  select v_id, muscle_code, role from training.exercise_muscles where exercise_id = v_src.id;

  insert into training.outbox (event_type, tenant_id, payload)
  values ('ExerciseCreated', v_tenant, jsonb_build_object('exercise_id', v_id, 'tenant_id', v_tenant));
  return v_id;
exception when unique_violation then
  raise exception 'Ya tienes un ejercicio con ese nombre' using errcode = '23505';
end;
$$;

-- null = no cambiar; '' = borrar. p_muscles reemplaza la lista completa.
create or replace function training.update_exercise(
  p_exercise_id     uuid,
  p_name            text   default null,
  p_group_code      text   default null,
  p_muscles         jsonb  default null,
  p_equipment       text[] default null,
  p_video_url       text   default null,
  p_technique_notes text   default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row training.exercises;
begin
  select * into v_row from training.exercises where id = p_exercise_id for update;
  if not found or not training.can_edit(v_row.tenant_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_row.archived_at is not null then
    raise exception 'El ejercicio está archivado' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_equipment) q where q is null or char_length(btrim(q)) not between 1 and 40) then
    raise exception 'Material inválido' using errcode = '22023';
  end if;

  update training.exercises set
    name            = coalesce(btrim(p_name), name),
    group_code      = coalesce(p_group_code, group_code),
    equipment       = coalesce(p_equipment, equipment),
    video_url       = case when p_video_url is null then video_url else nullif(btrim(p_video_url), '') end,
    technique_notes = case when p_technique_notes is null then technique_notes else nullif(btrim(p_technique_notes), '') end,
    updated_at      = now()
  where id = p_exercise_id;
  if p_muscles is not null then
    perform training.set_exercise_muscles(p_exercise_id, p_muscles);
  end if;
exception when unique_violation then
  raise exception 'Ya tienes un ejercicio con ese nombre' using errcode = '23505';
end;
$$;

-- No se borran: una rutina o un resultado viejo puede usarlos.
create or replace function training.set_exercise_archived(p_exercise_id uuid, p_archived boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row training.exercises;
begin
  select * into v_row from training.exercises where id = p_exercise_id for update;
  if not found or not training.can_edit(v_row.tenant_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_archived is null or p_archived = (v_row.archived_at is not null) then
    raise exception 'El ejercicio ya está así' using errcode = '22023';
  end if;
  if not p_archived then
    perform training.check_exercise_limit(v_row.tenant_id);
  end if;
  update training.exercises
  set archived_at = case when p_archived then now() end, updated_at = now()
  where id = p_exercise_id;
exception when unique_violation then
  raise exception 'Ya tienes un ejercicio con ese nombre' using errcode = '23505';
end;
$$;

create or replace function training.set_use_afondo_library(p_use boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := training.creation_scope(false);
begin
  if p_use is null then
    raise exception 'Valor inválido' using errcode = '22023';
  end if;
  update training.coaches set use_afondo_library = p_use, updated_at = now() where tenant_id = v_tenant;
end;
$$;


-- =============================================================================
-- RPC: formatos
-- =============================================================================

create or replace function training.create_format(
  p_name text, p_category text, p_base_type text,
  p_parameters jsonb default '{}'::jsonb, p_for_afondo boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := training.creation_scope(coalesce(p_for_afondo, false));
  v_id     uuid;
begin
  if v_tenant is not null and
     (select count(*) from training.workout_formats where tenant_id = v_tenant) >= 200 then
    raise exception 'Llegaste al máximo de formatos' using errcode = '54000';
  end if;
  insert into training.workout_formats (tenant_id, name, category, base_type, parameters, position)
  values (v_tenant, btrim(p_name), p_category, p_base_type, coalesce(p_parameters, '{}'::jsonb), 100)
  returning id into v_id;

  insert into training.outbox (event_type, tenant_id, payload)
  values ('FormatCreated', v_tenant, jsonb_build_object('format_id', v_id, 'tenant_id', v_tenant));
  return v_id;
exception when unique_violation then
  raise exception 'Ya tienes un formato con ese nombre' using errcode = '23505';
end;
$$;

-- El tipo no cambia: para otro comportamiento se crea otro formato.
create or replace function training.update_format(
  p_format_id uuid, p_name text default null, p_category text default null, p_parameters jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row training.workout_formats;
begin
  select * into v_row from training.workout_formats where id = p_format_id for update;
  if not found or not training.can_edit(v_row.tenant_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_row.archived_at is not null then
    raise exception 'El formato está archivado' using errcode = '22023';
  end if;
  update training.workout_formats set
    name       = coalesce(btrim(p_name), name),
    category   = coalesce(p_category, category),
    parameters = coalesce(p_parameters, parameters),
    updated_at = now()
  where id = p_format_id;
exception when unique_violation then
  raise exception 'Ya tienes un formato con ese nombre' using errcode = '23505';
end;
$$;

create or replace function training.set_format_archived(p_format_id uuid, p_archived boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row training.workout_formats;
begin
  select * into v_row from training.workout_formats where id = p_format_id for update;
  if not found or not training.can_edit(v_row.tenant_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_archived is null or p_archived = (v_row.archived_at is not null) then
    raise exception 'El formato ya está así' using errcode = '22023';
  end if;
  update training.workout_formats
  set archived_at = case when p_archived then now() end, updated_at = now()
  where id = p_format_id;
exception when unique_violation then
  raise exception 'Ya tienes un formato con ese nombre' using errcode = '23505';
end;
$$;

-- El coach elige cuáles formatos de Afondo ocupa. Repetirlo no falla.
create or replace function training.set_format_in_use(p_format_id uuid, p_in_use boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := training.creation_scope(false);
begin
  if p_in_use is null then
    raise exception 'Valor inválido' using errcode = '22023';
  end if;
  if not exists (select 1 from training.workout_formats where id = p_format_id and tenant_id is null) then
    raise exception 'El formato no existe' using errcode = 'P0002';
  end if;
  if p_in_use then
    delete from training.hidden_formats where tenant_id = v_tenant and format_id = p_format_id;
  else
    insert into training.hidden_formats (tenant_id, format_id) values (v_tenant, p_format_id)
    on conflict do nothing;
  end if;
end;
$$;

-- Borra de verdad lo que un coach archivó hace más de un año. Lo de Afondo no se toca.
-- OJO: la migración de rutinas debe reemplazarla para saltarse lo que use una rutina.
create or replace function training.purge_archived()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from training.exercises
  where tenant_id is not null and archived_at < now() - interval '1 year';
  delete from training.workout_formats
  where tenant_id is not null and archived_at < now() - interval '1 year';
$$;

revoke all on all functions in schema training from public, anon, authenticated, service_role;
grant execute on function
  training.create_exercise(text, text, jsonb, text[], text, text, boolean),
  training.copy_exercise(uuid, text),
  training.update_exercise(uuid, text, text, jsonb, text[], text, text),
  training.set_exercise_archived(uuid, boolean),
  training.set_use_afondo_library(boolean),
  training.create_format(text, text, text, jsonb, boolean),
  training.update_format(uuid, text, text, jsonb),
  training.set_format_archived(uuid, boolean),
  training.set_format_in_use(uuid, boolean)
to authenticated;


select cron.schedule('purge-archived-catalog', '27 9 * * *', 'select training.purge_archived()');


-- ---------- Auditoría: solo lo de Afondo, que afecta a todos ----------

create or replace trigger audit_exercises_insert
  after insert on training.exercises
  for each row when (new.tenant_id is null)
  execute function audit.record_change('id', 'name', 'group_code', 'video_url', 'archived_at');
create or replace trigger audit_exercises_update
  after update on training.exercises
  for each row when (old.tenant_id is null)
  execute function audit.record_change('id', 'name', 'group_code', 'video_url', 'archived_at');
create or replace trigger audit_formats_update
  after update on training.workout_formats
  for each row when (old.tenant_id is null)
  execute function audit.record_change('id', 'name', 'category', 'parameters', 'archived_at');

insert into ops.event_handlers (event_type, consumer, handler_function) values
  ('CoachRoleGranted', 'training', 'on_coach_role_granted')
on conflict (event_type, consumer) do update set handler_function = excluded.handler_function;
