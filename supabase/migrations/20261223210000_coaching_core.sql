-- =============================================================================
-- Migración 2: coaching (núcleo) + dispatcher de eventos
--
-- Idempotente. Escrituras solo por RPC, lecturas con RLS, anon sin acceso.
--
-- Fuera de esta migración, a propósito:
--   * Vitrina (certificaciones, fotos, contenidos, servicios y búsqueda del
--     directorio): va en la siguiente migración de coaching, con su Storage.
--   * coaching.athlete_access existe pero queda vacía hasta que `roster` emita
--     eventos: nadie es "mi atleta" todavía.
-- =============================================================================

create extension if not exists pg_cron with schema pg_catalog;

create schema if not exists coaching;
revoke all on schema coaching from public, anon;
grant usage on schema coaching to authenticated;


-- =============================================================================
-- IDENTITY: funciones para otros módulos. Solo las llaman RPC SECURITY DEFINER.
-- =============================================================================

-- Tenant del coach que llama. null si no es coach o está desactivado.
create or replace function identity.my_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.tenant_id
  from identity.user_roles r
  join identity.profiles p on p.user_id = r.user_id
  where r.user_id = (select auth.uid())
    and r.role = 'coach'
    and p.status = 'active';
$$;

create or replace function identity.is_user_active(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from identity.profiles where user_id = p_user_id and status = 'active'
  );
$$;

revoke all on function identity.my_tenant_id(), identity.is_user_active(uuid)
  from public, anon, authenticated, service_role;


-- =============================================================================
-- COACHING: tablas
-- =============================================================================

-- id = tenant_id, creado por identity (ADR-043). owner_user_id sin FK: es de otro
-- módulo, y borrar una cuenta no debe arrastrar el historial de sus atletas.
create table if not exists coaching.organizations (
  id            uuid        primary key,
  owner_user_id uuid        not null,
  name          text        not null default '' check (char_length(name) <= 120),
  timezone      text        not null default 'America/Mexico_City',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists organizations_owner_idx on coaching.organizations (owner_user_id);

-- Solo redes conocidas y solo https: un enlace `javascript:` ejecutaría código al tocarlo.
create or replace function coaching.valid_social_links(p_links jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_links) <> 'object' then false else not exists (
    select 1 from jsonb_each(p_links) e
    where e.key not in ('instagram', 'tiktok', 'youtube', 'facebook', 'website')
       or jsonb_typeof(e.value) <> 'string'
       or (e.value #>> '{}') !~ '^https://[^\s]+$'
       or char_length(e.value #>> '{}') > 300
  ) end;
$$;
revoke all on function coaching.valid_social_links(jsonb)
  from public, anon, authenticated, service_role;

-- TODO lo de esta tabla es público cuando el coach está listado.
-- Lo privado va en coach_contacts (ADR-044).
create table if not exists coaching.coach_profiles (
  id                uuid        primary key default gen_random_uuid(),
  tenant_id         uuid        not null references coaching.organizations (id) on delete cascade,
  user_id           uuid        not null unique,
  slug              text        unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 50),
  brand_name        text        check (char_length(brand_name) between 1 and 120),
  bio               text        check (char_length(bio) <= 2000),
  specialties       text[]      not null default '{}' check (cardinality(specialties) <= 10),
  years_experience  smallint    check (years_experience between 0 and 80),
  education         text        check (char_length(education) <= 2000),
  sports_experience text        check (char_length(sports_experience) <= 2000),
  methodology       text        check (char_length(methodology) <= 2000),
  modality          text        check (modality in ('in_person', 'online', 'hybrid')),
  social_links      jsonb       not null default '{}'::jsonb check (coaching.valid_social_links(social_links)),
  listing_status    text        not null default 'unlisted' check (listing_status in ('unlisted', 'listed')),
  verified_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint coach_profiles_listed_is_complete
    check (listing_status = 'unlisted' or (slug is not null and brand_name is not null))
);
create index if not exists coach_profiles_tenant_idx on coaching.coach_profiles (tenant_id);
create index if not exists coach_profiles_listed_idx
  on coaching.coach_profiles (brand_name) where listing_status = 'listed';

create table if not exists coaching.coach_contacts (
  tenant_id          uuid        primary key references coaching.organizations (id) on delete cascade,
  contact_visibility text        not null default 'athletes'
                     check (contact_visibility in ('athletes', 'public', 'nobody')),
  contact_whatsapp   text        check (contact_whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  whatsapp_greeting  text        check (char_length(whatsapp_greeting) <= 300),
  reply_hours        text        check (char_length(reply_hours) <= 120),
  contact_email      text        check (contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact_email) <= 254),
  booking_url        text        check (booking_url ~ '^https://[^\s]+$' and char_length(booking_url) <= 500),
  video_room_url     text        check (video_room_url ~ '^https://[^\s]+$' and char_length(video_room_url) <= 500),
  updated_at         timestamptz not null default now()
);
comment on column coaching.coach_contacts.contact_visibility is
  'Aplica a WhatsApp, correo y agenda. video_room_url siempre es solo para sus atletas.';

-- Copia local de Roster.
create table if not exists coaching.athlete_access (
  tenant_id       uuid        not null,
  athlete_user_id uuid        not null,
  status          text        not null check (status in ('active', 'frozen', 'ended')),
  updated_at      timestamptz not null default now(),
  primary key (tenant_id, athlete_user_id)
);
create index if not exists athlete_access_athlete_idx
  on coaching.athlete_access (athlete_user_id, tenant_id) where status = 'active';

create table if not exists coaching.outbox (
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
create index if not exists outbox_pending_idx
  on coaching.outbox (created_at) where status = 'pending';

create table if not exists coaching.inbox (
  event_id    uuid        primary key,
  event_type  text        not null,
  received_at timestamptz not null default now()
);

alter table coaching.organizations  enable row level security;
alter table coaching.coach_profiles enable row level security;
alter table coaching.coach_contacts enable row level security;
alter table coaching.athlete_access enable row level security;
alter table coaching.outbox         enable row level security;  -- sin policies
alter table coaching.inbox          enable row level security;  -- sin policies

revoke all on all tables in schema coaching from public, anon, authenticated, service_role;
grant select on coaching.organizations, coaching.coach_profiles,
                coaching.coach_contacts, coaching.athlete_access to authenticated;


-- ---------- Policies de lectura ----------

drop policy if exists organizations_select on coaching.organizations;
create policy organizations_select on coaching.organizations
  for select to authenticated
  using (owner_user_id = (select auth.uid()) or (select identity.is_admin()));

-- El atleta ve su fila; el coach, las de su negocio.
drop policy if exists athlete_access_select on coaching.athlete_access;
create policy athlete_access_select on coaching.athlete_access
  for select to authenticated
  using (
    athlete_user_id = (select auth.uid())
    or tenant_id in (
      select o.id from coaching.organizations o where o.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists coach_profiles_select on coaching.coach_profiles;
create policy coach_profiles_select on coaching.coach_profiles
  for select to authenticated
  using (
    listing_status = 'listed'
    or user_id = (select auth.uid())
    or tenant_id in (
      select a.tenant_id from coaching.athlete_access a
      where a.athlete_user_id = (select auth.uid()) and a.status = 'active'
    )
    or (select identity.is_admin())
  );

-- Los demás reciben el contacto solo por coaching.get_coach_contact().
drop policy if exists coach_contacts_select on coaching.coach_contacts;
create policy coach_contacts_select on coaching.coach_contacts
  for select to authenticated
  using (
    tenant_id in (
      select o.id from coaching.organizations o where o.owner_user_id = (select auth.uid())
    )
    or (select identity.is_admin())
  );


-- =============================================================================
-- COACHING: handlers de eventos (los llama el dispatcher)
-- =============================================================================

create or replace function coaching.on_coach_role_granted(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (p_payload ->> 'user_id')::uuid;
begin
  insert into coaching.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;  -- ya se procesó

  insert into coaching.organizations (id, owner_user_id) values (p_tenant_id, v_user);
  insert into coaching.coach_profiles (tenant_id, user_id) values (p_tenant_id, v_user);
  insert into coaching.coach_contacts (tenant_id) values (p_tenant_id);

  insert into coaching.outbox (event_type, tenant_id, payload)
  values ('CoachProfileCreated', p_tenant_id,
          jsonb_build_object('tenant_id', p_tenant_id, 'user_id', v_user));
end;
$$;

-- Un coach desactivado sale del directorio. Si regresa, el admin lo vuelve a aprobar.
create or replace function coaching.on_user_deactivated(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
begin
  insert into coaching.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;

  update coaching.coach_profiles
  set listing_status = 'unlisted', updated_at = now()
  where user_id = (p_payload ->> 'user_id')::uuid and listing_status = 'listed'
  returning tenant_id into v_tenant;

  if found then
    insert into coaching.outbox (event_type, tenant_id, payload)
    values ('CoachUnlisted', v_tenant, jsonb_build_object('tenant_id', v_tenant));
  end if;
end;
$$;

revoke all on function
  coaching.on_coach_role_granted(uuid, text, uuid, jsonb),
  coaching.on_user_deactivated(uuid, text, uuid, jsonb)
from public, anon, authenticated, service_role;

insert into ops.event_handlers (event_type, consumer, handler_function) values
  ('CoachRoleGranted', 'coaching', 'on_coach_role_granted'),
  ('UserDeactivated',  'coaching', 'on_user_deactivated')
on conflict (event_type, consumer) do update set handler_function = excluded.handler_function;


-- =============================================================================
-- COACHING: RPC del coach. null = no cambiar; '' = borrar.
-- =============================================================================

create or replace function coaching.update_my_organization(
  p_name text default null, p_timezone text default null
)
returns coaching.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_org    coaching.organizations;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform 1 from coaching.organizations where id = v_tenant for update;
  if not found then
    raise exception 'Tu perfil de coach se está preparando' using errcode = 'P0002';
  end if;
  if p_timezone is not null and not exists (
    select 1 from pg_catalog.pg_timezone_names where name = p_timezone
  ) then
    raise exception 'Zona horaria inválida' using errcode = '22023';
  end if;

  update coaching.organizations set
    name       = coalesce(btrim(p_name), name),
    timezone   = coalesce(p_timezone, timezone),
    updated_at = now()
  where id = v_tenant
  returning * into v_org;
  return v_org;
end;
$$;

-- No recibe listing_status ni verified_at: esos son solo del admin.
create or replace function coaching.update_my_coach_profile(
  p_slug              text     default null,
  p_brand_name        text     default null,
  p_bio               text     default null,
  p_specialties       text[]   default null,
  p_years_experience  smallint default null,
  p_education         text     default null,
  p_sports_experience text     default null,
  p_methodology       text     default null,
  p_modality          text     default null,
  p_social_links      jsonb    default null
)
returns coaching.coach_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant  uuid := identity.my_tenant_id();
  v_profile coaching.coach_profiles;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_profile from coaching.coach_profiles
  where user_id = auth.uid() and tenant_id = v_tenant for update;
  if not found then
    raise exception 'Tu perfil de coach se está preparando' using errcode = 'P0002';
  end if;
  if exists (select 1 from unnest(p_specialties) s where s is null or s !~ '^[a-z_]{2,40}$') then
    raise exception 'Especialidad inválida' using errcode = '22023';
  end if;
  if v_profile.listing_status = 'listed' and (btrim(p_slug) = '' or btrim(p_brand_name) = '') then
    raise exception 'Un perfil público necesita nombre y enlace' using errcode = '22023';
  end if;

  begin
    update coaching.coach_profiles set
      slug              = case when p_slug is null then slug else nullif(lower(btrim(p_slug)), '') end,
      brand_name        = case when p_brand_name is null then brand_name else nullif(btrim(p_brand_name), '') end,
      bio               = case when p_bio is null then bio else nullif(btrim(p_bio), '') end,
      specialties       = coalesce(p_specialties, specialties),
      years_experience  = coalesce(p_years_experience, years_experience),
      education         = case when p_education is null then education else nullif(btrim(p_education), '') end,
      sports_experience = case when p_sports_experience is null then sports_experience else nullif(btrim(p_sports_experience), '') end,
      methodology       = case when p_methodology is null then methodology else nullif(btrim(p_methodology), '') end,
      modality          = case when p_modality is null then modality else nullif(p_modality, '') end,
      social_links      = coalesce(p_social_links, social_links),
      updated_at        = now()
    where id = v_profile.id
    returning * into v_profile;
  exception when unique_violation then
    raise exception 'Ese enlace ya está ocupado' using errcode = '23505';
  end;

  insert into coaching.outbox (event_type, tenant_id, payload)
  values ('CoachProfileUpdated', v_tenant, jsonb_build_object('tenant_id', v_tenant));
  return v_profile;
end;
$$;

create or replace function coaching.update_my_contact(
  p_contact_visibility text default null,
  p_contact_whatsapp   text default null,
  p_whatsapp_greeting  text default null,
  p_reply_hours        text default null,
  p_contact_email      text default null,
  p_booking_url        text default null,
  p_video_room_url     text default null
)
returns coaching.coach_contacts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant  uuid := identity.my_tenant_id();
  v_contact coaching.coach_contacts;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform 1 from coaching.coach_contacts where tenant_id = v_tenant for update;
  if not found then
    raise exception 'Tu perfil de coach se está preparando' using errcode = 'P0002';
  end if;

  update coaching.coach_contacts set
    contact_visibility = coalesce(p_contact_visibility, contact_visibility),
    contact_whatsapp   = case when p_contact_whatsapp is null then contact_whatsapp else nullif(btrim(p_contact_whatsapp), '') end,
    whatsapp_greeting  = case when p_whatsapp_greeting is null then whatsapp_greeting else nullif(btrim(p_whatsapp_greeting), '') end,
    reply_hours        = case when p_reply_hours is null then reply_hours else nullif(btrim(p_reply_hours), '') end,
    contact_email      = case when p_contact_email is null then contact_email else nullif(btrim(p_contact_email), '') end,
    booking_url        = case when p_booking_url is null then booking_url else nullif(btrim(p_booking_url), '') end,
    video_room_url     = case when p_video_room_url is null then video_room_url else nullif(btrim(p_video_room_url), '') end,
    updated_at         = now()
  where tenant_id = v_tenant
  returning * into v_contact;
  return v_contact;
end;
$$;

-- Contacto de un coach para quien lo mira. Sin filas = no le toca ver nada.
--   WhatsApp, correo y agenda: según contact_visibility ('public' solo se abre a
--   todos si el coach está listado; mientras, lo ven sus atletas).
--   Videollamada: solo sus atletas activos.
create or replace function coaching.get_coach_contact(p_tenant_id uuid)
returns table (
  contact_whatsapp text, whatsapp_greeting text, reply_hours text,
  contact_email text, booking_url text, video_room_url text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_athlete boolean;
  v_is_listed  boolean;
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  -- Evita que alguien recorra el directorio copiando teléfonos.
  if not ops.check_rate_limit('coach_contact:' || auth.uid()::text, 100, 3600) then
    raise exception 'Demasiadas consultas, intenta más tarde' using errcode = '54000';
  end if;

  select exists (
    select 1 from coaching.athlete_access a
    where a.tenant_id = p_tenant_id and a.athlete_user_id = auth.uid() and a.status = 'active'
  ) into v_is_athlete;
  select exists (
    select 1 from coaching.coach_profiles p
    where p.tenant_id = p_tenant_id and p.listing_status = 'listed'
  ) into v_is_listed;

  return query
  select case when v.open then c.contact_whatsapp end,
         case when v.open then c.whatsapp_greeting end,
         case when v.open then c.reply_hours end,
         case when v.open then c.contact_email end,
         case when v.open then c.booking_url end,
         case when v_is_athlete then c.video_room_url end
  from coaching.coach_contacts c
  cross join lateral (
    select (c.contact_visibility = 'athletes' and v_is_athlete)
        or (c.contact_visibility = 'public' and (v_is_athlete or v_is_listed)) as open
  ) v
  where c.tenant_id = p_tenant_id and (v.open or v_is_athlete);
end;
$$;


-- =============================================================================
-- COACHING: RPC del admin
-- =============================================================================

create or replace function coaching.list_coach(p_tenant_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile coaching.coach_profiles;
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_profile from coaching.coach_profiles
  where tenant_id = p_tenant_id for update;
  if not found then
    raise exception 'El coach no existe' using errcode = 'P0002';
  end if;
  if v_profile.listing_status <> 'unlisted' then
    raise exception 'El coach ya está en el directorio' using errcode = '22023';
  end if;
  if not identity.is_user_active(v_profile.user_id) then
    raise exception 'El coach está desactivado' using errcode = '22023';
  end if;
  if v_profile.slug is null or v_profile.brand_name is null then
    raise exception 'Al perfil le falta nombre o enlace' using errcode = '22023';
  end if;

  update coaching.coach_profiles
  set listing_status = 'listed', updated_at = now() where id = v_profile.id;
  insert into coaching.outbox (event_type, tenant_id, payload)
  values ('CoachListed', p_tenant_id, jsonb_build_object('tenant_id', p_tenant_id));
end;
$$;

create or replace function coaching.unlist_coach(p_tenant_id uuid)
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
  select listing_status into v_status from coaching.coach_profiles
  where tenant_id = p_tenant_id for update;
  if not found then
    raise exception 'El coach no existe' using errcode = 'P0002';
  end if;
  if v_status <> 'listed' then
    raise exception 'El coach no está en el directorio' using errcode = '22023';
  end if;

  update coaching.coach_profiles
  set listing_status = 'unlisted', updated_at = now() where tenant_id = p_tenant_id;
  insert into coaching.outbox (event_type, tenant_id, payload)
  values ('CoachUnlisted', p_tenant_id, jsonb_build_object('tenant_id', p_tenant_id));
end;
$$;

-- p_verified = false quita la insignia (queda en la bitácora, sin evento).
create or replace function coaching.verify_coach(p_tenant_id uuid, p_verified boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_verified_at timestamptz;
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select verified_at into v_verified_at from coaching.coach_profiles
  where tenant_id = p_tenant_id for update;
  if not found then
    raise exception 'El coach no existe' using errcode = 'P0002';
  end if;
  if p_verified is null or p_verified = (v_verified_at is not null) then
    raise exception 'La insignia ya está así' using errcode = '22023';
  end if;

  update coaching.coach_profiles
  set verified_at = case when p_verified then now() end, updated_at = now()
  where tenant_id = p_tenant_id;
  if p_verified then
    insert into coaching.outbox (event_type, tenant_id, payload)
    values ('CoachVerified', p_tenant_id, jsonb_build_object('tenant_id', p_tenant_id));
  end if;
end;
$$;

revoke all on function
  coaching.update_my_organization(text, text),
  coaching.update_my_coach_profile(text, text, text, text[], smallint, text, text, text, text, jsonb),
  coaching.update_my_contact(text, text, text, text, text, text, text),
  coaching.get_coach_contact(uuid),
  coaching.list_coach(uuid),
  coaching.unlist_coach(uuid),
  coaching.verify_coach(uuid, boolean)
from public, anon;
grant execute on function
  coaching.update_my_organization(text, text),
  coaching.update_my_coach_profile(text, text, text, text[], smallint, text, text, text, text, jsonb),
  coaching.update_my_contact(text, text, text, text, text, text, text),
  coaching.get_coach_contact(uuid),
  coaching.list_coach(uuid),
  coaching.unlist_coach(uuid),
  coaching.verify_coach(uuid, boolean)
to authenticated;

create or replace trigger audit_coach_profiles_status
  after update on coaching.coach_profiles
  for each row when (old.listing_status is distinct from new.listing_status
                  or old.verified_at is distinct from new.verified_at)
  execute function audit.record_change('tenant_id', 'listing_status', 'verified_at');


-- =============================================================================
-- OPS: dispatcher y purga
-- =============================================================================

-- Entrega eventos pendientes de todos los outbox a sus handlers.
--   * SKIP LOCKED: dos corridas a la vez no toman el mismo evento.
--   * Cada handler corre aislado: si uno falla, los demás se conservan. El evento
--     se reintenta completo y el inbox de cada módulo evita procesarlo dos veces.
--   * Reintentos a 1, 4, 9 y 16 minutos de creado; al quinto fallo queda `dead`.
--   * Un evento sin handler registrado se queda en `pending`.
create or replace function ops.dispatch_events(p_batch integer default 50)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schema  text;
  v_event   record;
  v_handler record;
  v_error   text;
  v_count   integer := 0;
begin
  for v_schema in
    select n.nspname from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where c.relname = 'outbox' and c.relkind = 'r'
      and n.nspname in ('identity', 'coaching', 'roster', 'training', 'delivery',
                        'scheduling', 'billing', 'notifications')
    order by 1
  loop
    for v_event in execute format($q$
      select o.id, o.event_type, o.tenant_id, o.payload, o.attempts
      from %I.outbox o
      where o.status = 'pending'
        and o.created_at + o.attempts * o.attempts * interval '1 minute' <= now()
        and exists (select 1 from ops.event_handlers h
                    where h.event_type = o.event_type and h.active)
      order by o.created_at
      limit $1
      for update of o skip locked $q$, v_schema) using p_batch
    loop
      v_error := null;
      for v_handler in
        select h.consumer, h.handler_function from ops.event_handlers h
        where h.event_type = v_event.event_type and h.active order by h.consumer
      loop
        begin
          execute format('select %I.%I($1, $2, $3, $4)', v_handler.consumer, v_handler.handler_function)
            using v_event.id, v_event.event_type, v_event.tenant_id, v_event.payload;
        exception when others then
          v_error := left(concat_ws('; ', v_error, v_handler.consumer || ': ' || sqlerrm), 1000);
        end;
      end loop;

      execute format($q$
        update %I.outbox set status = $1, attempts = attempts + 1, last_error = $2,
          processed_at = now() where id = $3 $q$, v_schema)
        using case when v_error is null then 'done'
                   when v_event.attempts >= 4 then 'dead'
                   else 'pending' end, v_error, v_event.id;
      v_count := v_count + 1;
    end loop;
  end loop;
  return v_count;
end;
$$;

-- Eventos entregados: 90 días (ADR-003). `failed` y `dead` se conservan.
create or replace function ops.purge_old_rows()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table record;
begin
  for v_table in
    select n.nspname, c.relname from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where c.relname in ('outbox', 'inbox') and c.relkind = 'r'
      and n.nspname in ('identity', 'coaching', 'roster', 'training', 'delivery',
                        'scheduling', 'notifications')
  loop
    if v_table.relname = 'outbox' then
      execute format('delete from %I.outbox where status = ''done'' and processed_at < now() - interval ''90 days''', v_table.nspname);
    else
      execute format('delete from %I.inbox where received_at < now() - interval ''90 days''', v_table.nspname);
    end if;
  end loop;
  delete from ops.rate_limits where window_start < now() - interval '2 days';
  delete from cron.job_run_details where end_time < now() - interval '3 days';
end;
$$;

revoke all on function ops.dispatch_events(integer), ops.purge_old_rows()
  from public, anon, authenticated, service_role;

-- cron.schedule con el mismo nombre reemplaza la tarea, no la duplica.
select cron.schedule('dispatch-events', '10 seconds', 'select ops.dispatch_events()');
select cron.schedule('purge-old-rows', '17 9 * * *', 'select ops.purge_old_rows()');
