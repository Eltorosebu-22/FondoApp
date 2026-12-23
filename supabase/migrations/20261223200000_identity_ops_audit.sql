-- =============================================================================
-- Migración 1: ops + audit + identity
--
-- Idempotente: se puede correr varias veces.
-- Convenciones: escrituras solo por RPC SECURITY DEFINER con search_path = ''
-- (ADR-006), lecturas con RLS (ADR-007), anon sin acceso a nada.
--
-- Fuera de esta migración, a propósito:
--   * Dispatcher (pg_cron): llega con su primer consumidor, en `coaching`.
--     Mientras tanto los eventos quedan en `pending`, sin perderse.
--   * Ver nombre y foto de mis atletas o coaches: necesita la copia local de la
--     relación; llega con `roster`.
--   * Foto de perfil: llega con el bucket de avatares.
-- =============================================================================

create schema if not exists ops;
create schema if not exists audit;
create schema if not exists identity;

revoke all on schema ops, audit, identity from public, anon;
grant usage on schema ops, audit, identity to authenticated;
grant usage on schema ops to service_role;

-- Supabase otorga permisos a anon/authenticated sobre todo lo nuevo en `public`.
-- Se quita para que nada quede abierto por olvido.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- Función que Supabase crea en el proyecto; la usa un event trigger, nadie la llama.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke all on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;


-- =============================================================================
-- OPS: infraestructura. Schema NO expuesto en la API.
-- =============================================================================

create table if not exists ops.rate_limits (
  key          text        not null check (char_length(key) between 1 and 200),
  window_start timestamptz not null,
  hits         integer     not null default 1,
  primary key (key, window_start)
);

create table if not exists ops.event_handlers (
  event_type       text    not null,
  consumer         text    not null check (consumer ~ '^[a-z_]+$'),
  handler_function text    not null check (handler_function ~ '^[a-z_0-9]+$'),
  active           boolean not null default true,
  primary key (event_type, consumer)
);
comment on table ops.event_handlers is
  'Qué función (consumer.handler_function) atiende cada evento. La lee el dispatcher.';

create table if not exists ops.app_versions (
  platform       text        primary key check (platform in ('ios', 'android')),
  min_version    text        not null check (min_version ~ '^\d{1,5}\.\d{1,5}\.\d{1,5}$'),
  latest_version text        not null check (latest_version ~ '^\d{1,5}\.\d{1,5}\.\d{1,5}$'),
  store_url      text        check (store_url ~ '^https://' and char_length(store_url) <= 500),
  message        text        check (char_length(message) <= 500),
  updated_at     timestamptz not null default now()
);

alter table ops.rate_limits    enable row level security;
alter table ops.event_handlers enable row level security;
alter table ops.app_versions   enable row level security;

revoke all on ops.rate_limits, ops.event_handlers, ops.app_versions
  from public, anon, authenticated, service_role;
grant select on ops.app_versions to authenticated;

-- `true` intencional: la versión mínima la lee cualquier usuario con sesión.
drop policy if exists app_versions_select on ops.app_versions;
create policy app_versions_select on ops.app_versions
  for select to authenticated using (true);

-- Devuelve true si la llamada está dentro del límite (ventana fija).
-- OJO: si quien la llama lanza una excepción, el conteo también se revierte.
create or replace function ops.check_rate_limit(
  p_key text, p_max integer, p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_hits   integer;
begin
  if p_max < 1 or p_window_seconds < 1 then
    raise exception 'Límite inválido' using errcode = '22023';
  end if;

  v_window := to_timestamp(
    floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds
  );

  insert into ops.rate_limits as r (key, window_start)
  values (p_key, v_window)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;

  delete from ops.rate_limits
  where key = p_key and window_start < v_window;

  return v_hits <= p_max;
end;
$$;

revoke all on function ops.check_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function ops.check_rate_limit(text, integer, integer) to service_role;


-- =============================================================================
-- AUDIT: bitácora escrita solo por triggers. Schema NO expuesto en la API.
-- =============================================================================

create table if not exists audit.log (
  id            bigint      generated always as identity primary key,
  occurred_at   timestamptz not null default now(),
  actor_user_id uuid,       -- null = sistema. Sin FK: la bitácora sobrevive al usuario.
  schema_name   text        not null,
  table_name    text        not null,
  action        text        not null check (action in ('insert', 'update', 'delete')),
  entity_id     text        not null,
  before        jsonb,
  after         jsonb
);

create index if not exists log_occurred_at_brin on audit.log using brin (occurred_at);
create index if not exists log_entity_id_idx on audit.log (entity_id);

alter table audit.log enable row level security;
revoke all on audit.log from public, anon, authenticated, service_role;
grant select on audit.log to authenticated;  -- la policy (más abajo) solo deja pasar a admin

-- Argumentos del trigger: 1) columna que identifica la fila; 2+) columnas a guardar.
-- Se listan las columnas para no copiar datos personales a la bitácora: ahí
-- quedarían aunque la cuenta se anonimice (ADR-017).
create or replace function audit.record_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old  jsonb;
  v_new  jsonb;
  v_cols text[] := tg_argv[0:];
begin
  if tg_op <> 'INSERT' then
    select jsonb_object_agg(e.key, e.value) into v_old
    from jsonb_each(to_jsonb(old)) e where e.key = any (v_cols);
  end if;
  if tg_op <> 'DELETE' then
    select jsonb_object_agg(e.key, e.value) into v_new
    from jsonb_each(to_jsonb(new)) e where e.key = any (v_cols);
  end if;

  insert into audit.log
    (actor_user_id, schema_name, table_name, action, entity_id, before, after)
  values
    (auth.uid(), tg_table_schema, tg_table_name, lower(tg_op),
     coalesce(v_new, v_old) ->> tg_argv[0], v_old, v_new);

  return null;
end;
$$;

revoke all on function audit.record_change()
  from public, anon, authenticated, service_role;


-- =============================================================================
-- IDENTITY: perfiles, roles y token. Schema EXPUESTO en la API.
-- =============================================================================

create table if not exists identity.profiles (
  user_id          uuid        primary key references auth.users (id) on delete cascade,
  full_name        text        not null default '' check (char_length(full_name) <= 120),
  avatar_path      text        check (char_length(avatar_path) <= 300),
  country          text        not null default 'MX' check (country ~ '^[A-Z]{2}$'),
  city             text        check (char_length(city) <= 120),
  locale           text        not null default 'es' check (locale in ('es')),
  timezone         text        not null default 'America/Mexico_City',
  weight_unit      text        not null default 'kg' check (weight_unit in ('kg', 'lb')),
  distance_unit    text        not null default 'km' check (distance_unit in ('km', 'mi')),
  week_start       text        not null default 'monday' check (week_start in ('monday', 'sunday')),
  contact_whatsapp text        check (contact_whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  status           text        not null default 'active' check (status in ('active', 'deactivated')),
  last_seen_at     timestamptz,
  archived_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- tenant_id = el negocio del coach. Lo crea identity al dar el rol y coaching
-- crea la organización con ese mismo id (viaja en CoachRoleGranted).
create table if not exists identity.user_roles (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  role       text        not null check (role in ('athlete', 'coach', 'admin')),
  tenant_id  uuid,
  granted_at timestamptz not null default now(),
  primary key (user_id, role),
  constraint user_roles_tenant_only_coach check ((role = 'coach') = (tenant_id is not null))
);

create table if not exists identity.outbox (
  id           uuid        primary key default gen_random_uuid(),
  event_type   text        not null,
  tenant_id    uuid,
  payload      jsonb       not null default '{}'::jsonb,  -- solo ids, sin datos personales
  status       text        not null default 'pending'
               check (status in ('pending', 'processing', 'done', 'failed', 'dead')),
  attempts     integer     not null default 0,
  last_error   text,
  created_at   timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists outbox_pending_idx
  on identity.outbox (created_at) where status = 'pending';

alter table identity.profiles   enable row level security;
alter table identity.user_roles enable row level security;
alter table identity.outbox     enable row level security;  -- sin policies: nadie la lee

revoke all on identity.profiles, identity.user_roles, identity.outbox
  from public, anon, authenticated, service_role;
grant select on identity.profiles, identity.user_roles to authenticated;


-- ---------- Helpers de autorización (consultan la base, no el token) ----------

create or replace function identity.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from identity.profiles
    where user_id = (select auth.uid()) and status = 'active'
  );
$$;

-- Exige sesión con segundo factor (aal2): regla no negociable 14.
create or replace function identity.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
    and exists (
      select 1
      from identity.user_roles r
      join identity.profiles p on p.user_id = r.user_id
      where r.user_id = (select auth.uid())
        and r.role = 'admin'
        and p.status = 'active'
    );
$$;

revoke all on function identity.is_active_user(), identity.is_admin() from public, anon;
grant execute on function identity.is_active_user(), identity.is_admin() to authenticated;


-- ---------- Policies de lectura. Sin policies de escritura: solo RPC ----------

drop policy if exists profiles_select on identity.profiles;
create policy profiles_select on identity.profiles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select identity.is_admin()));

drop policy if exists user_roles_select on identity.user_roles;
create policy user_roles_select on identity.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select identity.is_admin()));

drop policy if exists log_select_admin on audit.log;
create policy log_select_admin on audit.log
  for select to authenticated
  using ((select identity.is_admin()));


-- ---------- Alta de usuario ----------

-- Si esto falla, el registro falla: por eso limpia el nombre en vez de rechazarlo.
create or replace function identity.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into identity.profiles (user_id, full_name)
  values (
    new.id,
    left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name',
                        new.raw_user_meta_data ->> 'name', '')), 120)
  )
  on conflict (user_id) do nothing;

  -- El rol nunca sale de los metadatos: el usuario puede escribirlos.
  insert into identity.user_roles (user_id, role)
  values (new.id, 'athlete')
  on conflict (user_id, role) do nothing;

  insert into identity.outbox (event_type, payload)
  values ('UserRegistered', jsonb_build_object('user_id', new.id));

  return null;
end;
$$;

revoke all on function identity.handle_new_user()
  from public, anon, authenticated, service_role;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function identity.handle_new_user();


-- ---------- Token: agrega roles[] y tenant_id (ADR-008) ----------

-- Corre como supabase_auth_admin. Un usuario desactivado recibe roles vacíos.
create or replace function identity.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_roles  jsonb;
  v_tenant uuid;
  v_claims jsonb := coalesce(event -> 'claims', '{}'::jsonb);
begin
  select coalesce(jsonb_agg(r.role order by r.role), '[]'::jsonb),
         (array_agg(r.tenant_id) filter (where r.role = 'coach'))[1]
    into v_roles, v_tenant
  from identity.user_roles r
  join identity.profiles p on p.user_id = r.user_id
  where r.user_id = (event ->> 'user_id')::uuid
    and p.status = 'active';

  v_claims := v_claims || jsonb_build_object('roles', v_roles, 'tenant_id', v_tenant);
  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

revoke all on function identity.custom_access_token_hook(jsonb)
  from public, anon, authenticated, service_role;
grant usage on schema identity to supabase_auth_admin;
grant execute on function identity.custom_access_token_hook(jsonb) to supabase_auth_admin;
grant select on identity.user_roles to supabase_auth_admin;
grant select (user_id, status) on identity.profiles to supabase_auth_admin;

-- `true` intencional: solo para el rol interno de Auth, que arma el token.
drop policy if exists user_roles_select_auth_admin on identity.user_roles;
create policy user_roles_select_auth_admin on identity.user_roles
  for select to supabase_auth_admin using (true);
drop policy if exists profiles_select_auth_admin on identity.profiles;
create policy profiles_select_auth_admin on identity.profiles
  for select to supabase_auth_admin using (true);


-- ---------- RPC ----------

-- null = no cambiar. En ciudad y WhatsApp, '' = borrar.
create or replace function identity.update_my_profile(
  p_full_name        text default null,
  p_country          text default null,
  p_city             text default null,
  p_locale           text default null,
  p_timezone         text default null,
  p_weight_unit      text default null,
  p_distance_unit    text default null,
  p_week_start       text default null,
  p_contact_whatsapp text default null
)
returns identity.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile identity.profiles;
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  select * into v_profile from identity.profiles
  where user_id = auth.uid() for update;

  if v_profile.status <> 'active' then  -- pudo cambiar mientras esperaba el bloqueo
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if btrim(p_full_name) = '' then
    raise exception 'El nombre no puede quedar vacío' using errcode = '22023';
  end if;
  if p_timezone is not null and not exists (
    select 1 from pg_catalog.pg_timezone_names where name = p_timezone
  ) then
    raise exception 'Zona horaria inválida' using errcode = '22023';
  end if;

  update identity.profiles set
    full_name        = coalesce(btrim(p_full_name), full_name),
    country          = coalesce(p_country, country),
    city             = case when p_city is null then city
                            else nullif(btrim(p_city), '') end,
    locale           = coalesce(p_locale, locale),
    timezone         = coalesce(p_timezone, timezone),
    weight_unit      = coalesce(p_weight_unit, weight_unit),
    distance_unit    = coalesce(p_distance_unit, distance_unit),
    week_start       = coalesce(p_week_start, week_start),
    contact_whatsapp = case when p_contact_whatsapp is null then contact_whatsapp
                            else nullif(btrim(p_contact_whatsapp), '') end,
    updated_at       = now()
  where user_id = auth.uid()
  returning * into v_profile;

  return v_profile;
end;
$$;

-- Repetirla devuelve el mismo tenant_id y no emite otro evento.
-- El cliente debe renovar la sesión después, para que el token traiga el rol.
create or replace function identity.become_coach()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_tenant uuid;
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  -- Bloquea el perfil: dos toques a la vez no crean dos negocios.
  select status into v_status from identity.profiles
  where user_id = auth.uid() for update;
  if v_status <> 'active' then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  select tenant_id into v_tenant from identity.user_roles
  where user_id = auth.uid() and role = 'coach';
  if found then
    return v_tenant;
  end if;

  v_tenant := gen_random_uuid();
  insert into identity.user_roles (user_id, role, tenant_id)
  values (auth.uid(), 'coach', v_tenant);

  insert into identity.outbox (event_type, tenant_id, payload)
  values ('CoachRoleGranted', v_tenant,
          jsonb_build_object('user_id', auth.uid(), 'tenant_id', v_tenant));

  return v_tenant;
end;
$$;

create or replace function identity.deactivate_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'No puedes desactivar tu propia cuenta' using errcode = '22023';
  end if;

  select status into v_status from identity.profiles
  where user_id = p_user_id for update;
  if not found then
    raise exception 'El usuario no existe' using errcode = 'P0002';
  end if;
  if v_status <> 'active' then
    raise exception 'El usuario ya está desactivado' using errcode = '22023';
  end if;

  update identity.profiles
  set status = 'deactivated', updated_at = now()
  where user_id = p_user_id;

  insert into identity.outbox (event_type, payload)
  values ('UserDeactivated', jsonb_build_object('user_id', p_user_id));
end;
$$;

revoke all on function
  identity.update_my_profile(text, text, text, text, text, text, text, text, text),
  identity.become_coach(),
  identity.deactivate_user(uuid)
from public, anon;
grant execute on function
  identity.update_my_profile(text, text, text, text, text, text, text, text, text),
  identity.become_coach(),
  identity.deactivate_user(uuid)
to authenticated;


-- ---------- Versión mínima de la app: en `public` porque ops no se expone ----------

create or replace function public.get_app_version(p_platform text)
returns table (min_version text, latest_version text, store_url text, message text)
language sql
stable
security invoker
set search_path = ''
as $$
  select v.min_version, v.latest_version, v.store_url, v.message
  from ops.app_versions v
  where v.platform = p_platform;
$$;

create or replace function public.set_app_version(
  p_platform text, p_min_version text, p_latest_version text,
  p_store_url text default null, p_message text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  insert into ops.app_versions (platform, min_version, latest_version, store_url, message)
  values (p_platform, p_min_version, p_latest_version, p_store_url, p_message)
  on conflict (platform) do update set
    min_version    = excluded.min_version,
    latest_version = excluded.latest_version,
    store_url      = excluded.store_url,
    message        = excluded.message,
    updated_at     = now();

  -- Con la mínima por encima de la última, nadie podría abrir la app.
  if string_to_array(p_min_version, '.')::int[] > string_to_array(p_latest_version, '.')::int[] then
    raise exception 'La versión mínima no puede ser mayor que la última' using errcode = '22023';
  end if;
end;
$$;

revoke all on function
  public.get_app_version(text),
  public.set_app_version(text, text, text, text, text)
from public, anon;
grant execute on function
  public.get_app_version(text),
  public.set_app_version(text, text, text, text, text)
to authenticated;


-- ---------- Auditoría ----------

create or replace trigger audit_user_roles
  after insert or update or delete on identity.user_roles
  for each row execute function audit.record_change('user_id', 'role', 'tenant_id');

create or replace trigger audit_profiles_status
  after update on identity.profiles
  for each row when (old.status is distinct from new.status)
  execute function audit.record_change('user_id', 'status');

create or replace trigger audit_app_versions
  after insert or update or delete on ops.app_versions
  for each row execute function audit.record_change(
    'platform', 'min_version', 'latest_version', 'store_url', 'message');
