-- =============================================================================
-- Migración 12: vitrina del coach (Explorar)
--
-- Idempotente. Escrituras solo por RPC, lecturas con RLS, anon sin acceso.
--
--   * Explorar muestra a los coaches aprobados por el admin que además tienen plan. Sin
--     plan se ocultan solos y vuelven al pagar, sin otra aprobación.
--   * `CoachListed` / `CoachUnlisted` significan "se ve" / "no se ve" en Explorar.
--   * Lo que el admin quita sale de Explorar; los atletas del coach lo siguen viendo.
--   * Reportar y bloquear: lo exige la regla 1.2 de la App Store.
--   * Una rutina gratis se guarda en el historial aunque la persona no tenga coach.
--
-- Reglas: ADR-053.
-- =============================================================================


-- =============================================================================
-- COACHING: tablas
-- =============================================================================

alter table coaching.coach_profiles add column if not exists city text check (char_length(city) between 1 and 80);
alter table coaching.coach_profiles add column if not exists languages text[] not null default '{es}' check (cardinality(languages) <= 6);
alter table coaching.coach_profiles add column if not exists photo_updated_at timestamptz;
alter table coaching.coach_profiles add column if not exists has_plan boolean not null default false;
alter table coaching.coach_profiles add column if not exists plan_version integer not null default 0;
comment on column coaching.coach_profiles.photo_updated_at is 'null = sin foto. El archivo es coach-photos/<tenant_id>/photo.';
comment on column coaching.coach_profiles.has_plan is 'Copia de billing. Sin plan no aparece en Explorar.';

create table if not exists coaching.listing_requests (
  id          uuid        primary key default gen_random_uuid(),
  tenant_id   uuid        not null references coaching.organizations (id) on delete cascade,
  status      text        not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reason      text        check (char_length(reason) between 1 and 500),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid
);
create unique index if not exists listing_requests_pending_idx on coaching.listing_requests (tenant_id) where status = 'pending';
create index if not exists listing_requests_queue_idx on coaching.listing_requests (created_at) where status = 'pending';
create index if not exists listing_requests_tenant_idx on coaching.listing_requests (tenant_id, created_at desc);

-- El archivo es coach-certificates/<tenant_id>/<id>; solo lo abren el coach y el admin.
create table if not exists coaching.certifications (
  id         uuid        primary key,
  tenant_id  uuid        not null references coaching.organizations (id) on delete cascade,
  name       text        not null check (char_length(name) between 1 and 120),
  issuer     text        check (char_length(issuer) between 1 and 120),
  year       smallint    check (year between 1950 and 2100),
  created_at timestamptz not null default now()
);
create index if not exists certifications_tenant_idx on coaching.certifications (tenant_id, year desc);

create table if not exists coaching.contents (
  id              uuid        primary key,
  tenant_id       uuid        not null references coaching.organizations (id) on delete cascade,
  kind            text        not null check (kind in ('video', 'tip')),
  title           text        not null check (char_length(title) between 1 and 120),
  body            text        check (char_length(body) between 1 and 5000),
  video_url       text,
  discipline_code text        check (discipline_code ~ '^[a-z_]{2,40}$'),
  audience        text        not null default 'athletes' check (audience in ('athletes', 'public')),
  published_at    timestamptz,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check ((kind = 'video') = (video_url is not null)),
  check (kind = 'video' or body is not null)
);
comment on column coaching.contents.published_at is 'null = borrador.';
create index if not exists contents_explore_idx on coaching.contents (published_at desc)
  where audience = 'public' and published_at is not null and deleted_at is null;
create index if not exists contents_tenant_idx on coaching.contents (tenant_id, published_at desc);

-- Quitado de Explorar por el admin. Aparte de `contents` para que solo el coach lea el motivo.
create table if not exists coaching.content_removals (
  content_id uuid        primary key references coaching.contents (id) on delete cascade,
  tenant_id  uuid        not null,
  reason     text        not null check (char_length(reason) between 1 and 500),
  removed_at timestamptz not null default now()
);

create table if not exists coaching.blocks (
  user_id    uuid        not null,
  tenant_id  uuid        not null references coaching.organizations (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, tenant_id)
);

create table if not exists coaching.reports (
  id               uuid        primary key default gen_random_uuid(),
  reporter_user_id uuid        not null,
  tenant_id        uuid        not null references coaching.organizations (id) on delete cascade,
  target_type      text        not null check (target_type in ('coach', 'content', 'workout')),
  target_id        uuid        not null,
  reason           text        not null check (reason in ('dangerous', 'offensive', 'spam', 'copied', 'other')),
  note             text        check (char_length(note) between 1 and 500),
  created_at       timestamptz not null default now(),
  resolved_at      timestamptz,
  resolved_by      uuid
);
create unique index if not exists reports_open_idx on coaching.reports (reporter_user_id, target_type, target_id) where resolved_at is null;
create index if not exists reports_queue_idx on coaching.reports (created_at) where resolved_at is null;

update coaching.coach_profiles p set has_plan = e.plan_code <> 'none', plan_version = e.version
from billing.entitlements e where e.tenant_id = p.tenant_id and p.plan_version = 0;


-- =============================================================================
-- COACHING: RLS
-- =============================================================================

alter table coaching.listing_requests enable row level security;
alter table coaching.certifications   enable row level security;
alter table coaching.contents         enable row level security;
alter table coaching.content_removals enable row level security;
alter table coaching.blocks           enable row level security;
alter table coaching.reports          enable row level security;
revoke all on coaching.listing_requests, coaching.certifications, coaching.contents,
  coaching.content_removals, coaching.blocks, coaching.reports
from public, anon, authenticated, service_role;
grant select on coaching.listing_requests, coaching.certifications, coaching.contents,
  coaching.content_removals, coaching.blocks, coaching.reports to authenticated;

create or replace function coaching.my_blocked_tenants()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select tenant_id from coaching.blocks where user_id = auth.uid();
$$;
-- Los que se ven en Explorar. Es un dato público para cualquiera con sesión.
create or replace function coaching.visible_tenants()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select tenant_id from coaching.coach_profiles where listing_status = 'listed' and has_plan
    and tenant_id not in (select coaching.my_blocked_tenants());
$$;
create or replace function coaching.removed_contents()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select content_id from coaching.content_removals;
$$;

drop policy if exists coach_profiles_select on coaching.coach_profiles;
create policy coach_profiles_select on coaching.coach_profiles
  for select to authenticated using (
    tenant_id in (select coaching.visible_tenants())
    or user_id = (select auth.uid())
    or tenant_id in (select a.tenant_id from coaching.athlete_access a
                     where a.athlete_user_id = (select auth.uid()) and a.status = 'active')
    or (select identity.is_admin()));

-- Las certificaciones se ven junto con el perfil.
drop policy if exists certifications_select on coaching.certifications;
create policy certifications_select on coaching.certifications
  for select to authenticated using (tenant_id in (select p.tenant_id from coaching.coach_profiles p));

drop policy if exists contents_select on coaching.contents;
create policy contents_select on coaching.contents
  for select to authenticated using (
    tenant_id in (select o.id from coaching.organizations o where o.owner_user_id = (select auth.uid()))
    or (published_at is not null and deleted_at is null and (
          tenant_id in (select a.tenant_id from coaching.athlete_access a
                        where a.athlete_user_id = (select auth.uid()) and a.status = 'active')
          or (audience = 'public' and tenant_id in (select coaching.visible_tenants())
              and id not in (select coaching.removed_contents()))))
    or (audience = 'public' and published_at is not null and (select identity.is_admin())));

do $$
declare
  v_table text;
begin
  foreach v_table in array array['listing_requests', 'content_removals'] loop
    execute format('drop policy if exists %I on coaching.%I', v_table || '_select', v_table);
    execute format($p$create policy %I on coaching.%I for select to authenticated using (
      tenant_id in (select o.id from coaching.organizations o where o.owner_user_id = (select auth.uid()))
      or (select identity.is_admin()))$p$, v_table || '_select', v_table);
  end loop;
end;
$$;
drop policy if exists blocks_select on coaching.blocks;
create policy blocks_select on coaching.blocks for select to authenticated using (user_id = (select auth.uid()));
-- El coach no sabe quién lo reportó.
drop policy if exists reports_select on coaching.reports;
create policy reports_select on coaching.reports for select to authenticated using ((select identity.is_admin()));


-- =============================================================================
-- COACHING: perfil, plan y aprobación
-- =============================================================================

drop function if exists coaching.update_my_coach_profile(text, text, text, text[], smallint, text, text, text, text, jsonb);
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
  p_social_links      jsonb    default null,
  p_city              text     default null,
  p_languages         text[]   default null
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
  if exists (select 1 from unnest(p_languages) l where l is null or l !~ '^[a-z]{2}$') then
    raise exception 'Idioma inválido' using errcode = '22023';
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
      city              = case when p_city is null then city else nullif(btrim(p_city), '') end,
      languages         = coalesce(p_languages, languages),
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
    where p.tenant_id = p_tenant_id and p.listing_status = 'listed' and p.has_plan
      and p.tenant_id not in (select coaching.my_blocked_tenants())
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

create or replace function coaching.my_tenant_with_plan()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_plan   boolean;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select has_plan into v_plan from coaching.coach_profiles where tenant_id = v_tenant;
  if not found then
    raise exception 'Tu perfil de coach se está preparando' using errcode = 'P0002';
  end if;
  if not v_plan then
    raise exception 'Tu cuenta no tiene un plan activo' using errcode = 'PT402';
  end if;
  return v_tenant;
end;
$$;

-- Cambió el plan: el coach aprobado se oculta o reaparece en Explorar.
create or replace function coaching.on_entitlements_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row coaching.coach_profiles;
  v_has boolean := p_payload ->> 'plan_code' <> 'none';
begin
  insert into coaching.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;
  select * into v_row from coaching.coach_profiles where tenant_id = p_tenant_id for update;
  if not found then
    raise exception 'El coach todavía no existe en coaching';  -- se reintenta
  end if;
  if v_row.plan_version >= (p_payload ->> 'version')::integer then return; end if;  -- evento viejo
  update coaching.coach_profiles set has_plan = v_has, plan_version = (p_payload ->> 'version')::integer
  where id = v_row.id;
  if v_row.listing_status = 'listed' and v_row.has_plan <> v_has then
    insert into coaching.outbox (event_type, tenant_id, payload)
    values (case when v_has then 'CoachListed' else 'CoachUnlisted' end, p_tenant_id, jsonb_build_object('tenant_id', p_tenant_id));
  end if;
end;
$$;

-- El coach pide aparecer en Explorar.
create or replace function coaching.request_listing()
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := coaching.my_tenant_with_plan();
  v_row    coaching.coach_profiles;
  v_id     uuid;
begin
  select * into v_row from coaching.coach_profiles where tenant_id = v_tenant for update;
  if v_row.listing_status = 'listed' then
    raise exception 'Tu perfil ya está aprobado' using errcode = '22023';
  end if;
  if v_row.slug is null or v_row.brand_name is null or v_row.bio is null or v_row.specialties = '{}' then
    raise exception 'Completa tu nombre, enlace, descripción y lo que entrenas' using errcode = '22023';
  end if;
  select id into v_id from coaching.listing_requests where tenant_id = v_tenant and status = 'pending';
  if found then return v_id; end if;  -- reintento
  if (select count(*) from coaching.listing_requests where tenant_id = v_tenant and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Ya pediste revisión varias veces hoy. Intenta mañana' using errcode = '54000';
  end if;
  insert into coaching.listing_requests (tenant_id) values (v_tenant) returning id into v_id;
  return v_id;
end;
$$;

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
  update coaching.listing_requests set status = 'approved', resolved_at = now(), resolved_by = auth.uid()
  where tenant_id = p_tenant_id and status = 'pending';
  if v_profile.has_plan then  -- sin plan se abre cuando pague
    insert into coaching.outbox (event_type, tenant_id, payload)
    values ('CoachListed', p_tenant_id, jsonb_build_object('tenant_id', p_tenant_id));
  end if;
end;
$$;

create or replace function coaching.reject_listing(p_tenant_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if char_length(btrim(p_reason)) between 1 and 500 is not true then
    raise exception 'Escribe el motivo' using errcode = '22023';
  end if;
  update coaching.listing_requests set status = 'rejected', reason = btrim(p_reason), resolved_at = now(), resolved_by = auth.uid()
  where tenant_id = p_tenant_id and status = 'pending';
  if not found then
    raise exception 'No hay una solicitud pendiente' using errcode = 'P0002';
  end if;
end;
$$;

-- Después de subir (o borrar) el archivo de la foto.
create or replace function coaching.set_my_photo(p_has_photo boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_has_photo and not exists (select 1 from storage.objects
      where bucket_id = 'coach-photos' and name = v_tenant::text || '/photo') then
    raise exception 'Primero sube la foto' using errcode = '22023';
  end if;
  update coaching.coach_profiles set photo_updated_at = case when p_has_photo then now() end, updated_at = now()
  where tenant_id = v_tenant;
end;
$$;

-- Crear o editar. El id lo genera la app, para que un reintento no cree dos.
create or replace function coaching.save_certification(p_id uuid, p_name text, p_issuer text default null, p_year smallint default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform 1 from coaching.coach_profiles where tenant_id = v_tenant for update;
  if exists (select 1 from coaching.certifications where id = p_id and tenant_id <> v_tenant) then
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  if (select count(*) from coaching.certifications where tenant_id = v_tenant and id <> p_id) >= 20 then
    raise exception 'Llegaste al máximo de 20 certificaciones' using errcode = '54000';
  end if;
  insert into coaching.certifications (id, tenant_id, name, issuer, year)
  values (p_id, v_tenant, btrim(p_name), nullif(btrim(p_issuer), ''), p_year)
  on conflict (id) do update set name = excluded.name, issuer = excluded.issuer, year = excluded.year;
exception when check_violation or not_null_violation then
  raise exception 'Datos de la certificación inválidos' using errcode = '22023';
end;
$$;

create or replace function coaching.delete_certification(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from coaching.certifications where id = p_id and tenant_id = identity.my_tenant_id();
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
end;
$$;


-- =============================================================================
-- COACHING: videos y consejos
-- =============================================================================

create or replace function coaching.save_content(
  p_id uuid, p_kind text, p_title text, p_body text default null, p_video_url text default null,
  p_discipline_code text default null, p_audience text default 'athletes', p_published boolean default false
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := coaching.my_tenant_with_plan();
  v_old    coaching.contents;
begin
  perform 1 from coaching.coach_profiles where tenant_id = v_tenant for update;
  select * into v_old from coaching.contents where id = p_id;
  if found and v_old.tenant_id <> v_tenant then
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  if v_old.deleted_at is not null or (v_old.id is not null and v_old.kind is distinct from p_kind) then
    raise exception 'No se puede editar así' using errcode = '22023';
  end if;
  if p_kind = 'video' and training.valid_video_url(p_video_url) is not true then
    raise exception 'Usa un enlace de YouTube o Vimeo' using errcode = '22023';
  end if;
  if v_old.id is null and (select count(*) from coaching.contents where tenant_id = v_tenant and deleted_at is null) >= 300 then
    raise exception 'Llegaste al máximo de 300 videos y consejos' using errcode = '54000';
  end if;
  insert into coaching.contents as c (id, tenant_id, kind, title, body, video_url, discipline_code, audience, published_at)
  values (p_id, v_tenant, p_kind, btrim(p_title), nullif(btrim(p_body), ''), p_video_url, p_discipline_code, p_audience,
          case when p_published then now() end)
  on conflict (id) do update set title = excluded.title, body = excluded.body, video_url = excluded.video_url,
    discipline_code = excluded.discipline_code, audience = excluded.audience, updated_at = now(),
    published_at = case when p_published then coalesce(c.published_at, now()) end;
exception when check_violation or not_null_violation then
  raise exception 'Revisa el título, el texto y quién lo ve' using errcode = '22023';
end;
$$;

-- Borrar (se recupera durante 30 días) o recuperar.
create or replace function coaching.set_content_deleted(p_id uuid, p_deleted boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := coaching.my_tenant_with_plan();
begin
  perform 1 from coaching.coach_profiles where tenant_id = v_tenant for update;
  if p_deleted is false and (select count(*) from coaching.contents where tenant_id = v_tenant and deleted_at is null) >= 300 then
    raise exception 'Llegaste al máximo de 300 videos y consejos' using errcode = '54000';
  end if;
  update coaching.contents set deleted_at = case when p_deleted then coalesce(deleted_at, now()) end, updated_at = now()
  where id = p_id and tenant_id = v_tenant and p_deleted is not null;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
end;
$$;

create or replace function coaching.purge_deleted()
returns void language sql security definer set search_path = '' as $$
  delete from coaching.contents where deleted_at < now() - interval '30 days';
$$;


-- =============================================================================
-- COACHING: moderar, reportar y bloquear
-- =============================================================================

-- p_reason null = devolverlo a Explorar.
create or replace function coaching.moderate_content(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid;
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select tenant_id into v_tenant from coaching.contents where id = p_id and audience = 'public';
  if not found then
    raise exception 'El contenido no existe' using errcode = 'P0002';
  end if;
  if p_reason is null then
    delete from coaching.content_removals where content_id = p_id;
    return;
  end if;
  if char_length(btrim(p_reason)) not between 1 and 500 then
    raise exception 'Escribe el motivo' using errcode = '22023';
  end if;
  insert into coaching.content_removals (content_id, tenant_id, reason) values (p_id, v_tenant, btrim(p_reason))
  on conflict (content_id) do update set reason = excluded.reason;
end;
$$;

-- Solo se reporta lo que la persona puede ver.
create or replace function coaching.report(p_target_type text, p_target_id uuid, p_reason text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid;
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not ops.check_rate_limit('report:' || auth.uid()::text, 20, 86400) then
    raise exception 'Demasiados reportes, intenta mañana' using errcode = '54000';
  end if;
  if p_target_type = 'workout' then
    v_tenant := (training.get_workout(p_target_id) #>> '{workout,tenant_id}')::uuid;
  elsif p_target_type = 'content' then
    select c.tenant_id into v_tenant from coaching.contents c
    where c.id = p_target_id and c.published_at is not null and c.deleted_at is null and (
      exists (select 1 from coaching.athlete_access a where a.tenant_id = c.tenant_id and a.athlete_user_id = auth.uid() and a.status = 'active')
      or (c.audience = 'public' and c.tenant_id in (select coaching.visible_tenants())
          and c.id not in (select coaching.removed_contents())));
  elsif p_target_type = 'coach' then
    select p.tenant_id into v_tenant from coaching.coach_profiles p
    where p.tenant_id = p_target_id and (p.tenant_id in (select coaching.visible_tenants())
      or exists (select 1 from coaching.athlete_access a where a.tenant_id = p.tenant_id and a.athlete_user_id = auth.uid()));
  end if;
  if v_tenant is null then
    raise exception 'Ya no está disponible' using errcode = 'P0002';
  end if;
  insert into coaching.reports (reporter_user_id, tenant_id, target_type, target_id, reason, note)
  values (auth.uid(), v_tenant, p_target_type, p_target_id, p_reason, nullif(btrim(p_note), ''))
  on conflict (reporter_user_id, target_type, target_id) where resolved_at is null do nothing;
exception when check_violation or not_null_violation then
  raise exception 'Elige un motivo' using errcode = '22023';
end;
$$;

-- Cierra todos los reportes abiertos de lo mismo.
create or replace function coaching.resolve_reports(p_target_type text, p_target_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  update coaching.reports set resolved_at = now(), resolved_by = auth.uid()
  where target_type = p_target_type and target_id = p_target_id and resolved_at is null;
end;
$$;

-- Bloquear: deja de ver su perfil y todo lo suyo en Explorar. El coach no se entera.
create or replace function coaching.set_coach_blocked(p_tenant_id uuid, p_blocked boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_blocked is not true then
    delete from coaching.blocks where user_id = auth.uid() and tenant_id = p_tenant_id;
    return;
  end if;
  if exists (select 1 from coaching.athlete_access where tenant_id = p_tenant_id and athlete_user_id = auth.uid() and status <> 'ended') then
    raise exception 'Es tu coach. Primero termina la relación' using errcode = '22023';
  end if;
  if not exists (select 1 from coaching.organizations where id = p_tenant_id and owner_user_id <> auth.uid()) then
    raise exception 'El coach no existe' using errcode = 'P0002';
  end if;
  if (select count(*) from coaching.blocks where user_id = auth.uid()) >= 500 then
    raise exception 'Llegaste al máximo de bloqueos' using errcode = '54000';
  end if;
  insert into coaching.blocks (user_id, tenant_id) values (auth.uid(), p_tenant_id) on conflict do nothing;
end;
$$;


-- =============================================================================
-- STORAGE: foto del coach (pública) y archivos de certificaciones (privados)
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('coach-photos', 'coach-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('coach-certificates', 'coach-certificates', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- La ruta exacta la decide la base: nadie escribe en la carpeta de otro ni crea archivos sueltos.
create or replace function coaching.owns_file(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case p_bucket
    when 'coach-photos' then p_name = identity.my_tenant_id()::text || '/photo'
    when 'coach-certificates' then exists (select 1 from coaching.certifications c
      where c.tenant_id = identity.my_tenant_id() and p_name = c.tenant_id::text || '/' || c.id::text)
    else false end;
$$;

drop policy if exists coach_files_select on storage.objects;
create policy coach_files_select on storage.objects for select to authenticated using (
  bucket_id in ('coach-photos', 'coach-certificates')
  and (coaching.owns_file(bucket_id, name) or (bucket_id = 'coach-certificates' and (select identity.is_admin()))));
drop policy if exists coach_files_insert on storage.objects;
create policy coach_files_insert on storage.objects for insert to authenticated with check (
  bucket_id in ('coach-photos', 'coach-certificates') and coaching.owns_file(bucket_id, name));
drop policy if exists coach_files_update on storage.objects;
create policy coach_files_update on storage.objects for update to authenticated
  using (bucket_id in ('coach-photos', 'coach-certificates') and coaching.owns_file(bucket_id, name))
  with check (bucket_id in ('coach-photos', 'coach-certificates') and coaching.owns_file(bucket_id, name));
drop policy if exists coach_files_delete on storage.objects;
create policy coach_files_delete on storage.objects for delete to authenticated using (
  bucket_id in ('coach-photos', 'coach-certificates') and coaching.owns_file(bucket_id, name));


-- =============================================================================
-- TRAINING: rutinas gratis, quitar y bloquear
-- =============================================================================

create table if not exists training.workout_removals (
  workout_id uuid        primary key references training.workouts (id) on delete cascade,
  tenant_id  uuid        not null,
  reason     text        not null check (char_length(reason) between 1 and 500),
  removed_at timestamptz not null default now()
);
alter table training.workout_removals enable row level security;
revoke all on training.workout_removals from public, anon, authenticated, service_role;
grant select on training.workout_removals to authenticated;
drop policy if exists workout_removals_select on training.workout_removals;
create policy workout_removals_select on training.workout_removals for select to authenticated using (
  tenant_id in (select c.tenant_id from training.coaches c where c.coach_user_id = (select auth.uid()))
  or (select identity.is_admin()));

create or replace function training.removed_workouts()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select workout_id from training.workout_removals;
$$;

drop policy if exists workouts_select on training.workouts;
create policy workouts_select on training.workouts
  for select to authenticated using (
    tenant_id in (select c.tenant_id from training.coaches c where c.coach_user_id = (select auth.uid()))
    or (deleted_at is null and visibility <> 'private' and tenant_id in (
          select a.tenant_id from training.athlete_access a
          where a.athlete_user_id = (select auth.uid()) and a.status = 'active'))
    or (deleted_at is null and visibility = 'public' and tenant_id in (select training.listed_tenants())
        and tenant_id not in (select coaching.my_blocked_tenants())
        and id not in (select training.removed_workouts()))
    or (visibility = 'public' and (select identity.is_admin())));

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
    or (w.deleted_at is null and w.visibility = 'public' and c.is_listed
        and w.id not in (select training.removed_workouts())
        and w.tenant_id not in (select coaching.my_blocked_tenants())));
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

-- Una rutina que la persona puede hacer por su cuenta: de su coach, o gratis en Explorar.
create or replace function training.can_log_workout(p_workout_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from training.workouts w join training.coaches c on c.tenant_id = w.tenant_id
    where w.id = p_workout_id and w.deleted_at is null and (
      (w.visibility <> 'private' and exists (select 1 from training.athlete_access a
        where a.tenant_id = w.tenant_id and a.athlete_user_id = auth.uid() and a.status = 'active'))
      or (w.visibility = 'public' and c.is_listed
        and w.id not in (select training.removed_workouts())
        and w.tenant_id not in (select coaching.my_blocked_tenants()))));
$$;

-- p_reason null = devolverla a Explorar. Funciona aunque el coach ya no tenga plan.
create or replace function training.moderate_workout(p_workout_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid;
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select tenant_id into v_tenant from training.workouts where id = p_workout_id and visibility = 'public';
  if not found then
    raise exception 'La rutina no existe' using errcode = 'P0002';
  end if;
  if p_reason is null then
    delete from training.workout_removals where workout_id = p_workout_id;
    return;
  end if;
  if char_length(btrim(p_reason)) not between 1 and 500 then
    raise exception 'Escribe el motivo' using errcode = '22023';
  end if;
  insert into training.workout_removals (workout_id, tenant_id, reason) values (p_workout_id, v_tenant, btrim(p_reason))
  on conflict (workout_id) do update set reason = excluded.reason;
end;
$$;


-- =============================================================================
-- DELIVERY: guardar una rutina gratis en el historial. Iguales a la migración 7, más eso.
-- =============================================================================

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
        when 'workout_id'      then training.valid_uuid(e.value)
        when 'workout_version' then training.valid_num(e.value, 1, 1000000)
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
  v_free      jsonb;
  v_exercises jsonb;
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
    elsif p_log ? 'workout_id' and not p_log ? 'assignment_id' then
      -- Rutina suelta o gratis: se guarda aunque no tenga coach, y solo la ve quien la hizo.
      if not training.can_log_workout((p_log ->> 'workout_id')::uuid) then
        raise exception 'Esta rutina ya no está disponible' using errcode = '42501';
      end if;
      v_free := training.get_workout((p_log ->> 'workout_id')::uuid);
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
    -- De aquí salen los músculos, solo si no cambió desde que la abrió.
    if v_free #>> '{workout,version}' = p_log ->> 'workout_version' then
      v_exercises := v_free -> 'exercises';
    end if;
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
    select e as x from jsonb_array_elements(coalesce(v_data -> 'exercises', v_exercises)) e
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
    coalesce(nullif(btrim(coalesce(v_data ->> 'title', v_free #>> '{workout,title}', p_log ->> 'title')), ''), 'Rutina'),
    coalesce(v_data ->> 'discipline_code', v_free #>> '{workout,discipline_code}', p_log ->> 'discipline_code'),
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


-- =============================================================================
-- Grants, auditoría, eventos y tareas
-- =============================================================================

revoke all on function
  coaching.my_blocked_tenants(), coaching.visible_tenants(), coaching.removed_contents(),
  coaching.update_my_coach_profile(text, text, text, text[], smallint, text, text, text, text, jsonb, text, text[]),
  coaching.get_coach_contact(uuid), coaching.my_tenant_with_plan(),
  coaching.on_entitlements_changed(uuid, text, uuid, jsonb), coaching.request_listing(), coaching.list_coach(uuid),
  coaching.reject_listing(uuid, text), coaching.set_my_photo(boolean),
  coaching.save_certification(uuid, text, text, smallint), coaching.delete_certification(uuid),
  coaching.save_content(uuid, text, text, text, text, text, text, boolean), coaching.set_content_deleted(uuid, boolean),
  coaching.purge_deleted(), coaching.moderate_content(uuid, text), coaching.report(text, uuid, text, text),
  coaching.resolve_reports(text, uuid), coaching.set_coach_blocked(uuid, boolean), coaching.owns_file(text, text),
  training.removed_workouts(), training.get_workout(uuid), training.can_log_workout(uuid), training.moderate_workout(uuid, text)
from public, anon, authenticated, service_role;
grant execute on function
  coaching.my_blocked_tenants(), coaching.visible_tenants(), coaching.removed_contents(),
  coaching.update_my_coach_profile(text, text, text, text[], smallint, text, text, text, text, jsonb, text, text[]),
  coaching.get_coach_contact(uuid), coaching.request_listing(), coaching.list_coach(uuid),
  coaching.reject_listing(uuid, text), coaching.set_my_photo(boolean),
  coaching.save_certification(uuid, text, text, smallint), coaching.delete_certification(uuid),
  coaching.save_content(uuid, text, text, text, text, text, text, boolean), coaching.set_content_deleted(uuid, boolean),
  coaching.moderate_content(uuid, text), coaching.report(text, uuid, text, text),
  coaching.resolve_reports(text, uuid), coaching.set_coach_blocked(uuid, boolean), coaching.owns_file(text, text),
  training.removed_workouts(), training.get_workout(uuid), training.moderate_workout(uuid, text)
to authenticated;

create or replace trigger audit_content_removals
  after insert or update or delete on coaching.content_removals
  for each row execute function audit.record_change('content_id', 'tenant_id', 'reason');
create or replace trigger audit_workout_removals
  after insert or update or delete on training.workout_removals
  for each row execute function audit.record_change('workout_id', 'tenant_id', 'reason');
create or replace trigger audit_listing_requests
  after insert or update on coaching.listing_requests
  for each row execute function audit.record_change('id', 'tenant_id', 'status', 'reason');

insert into ops.event_handlers (event_type, consumer, handler_function)
values ('CoachEntitlementsChanged', 'coaching', 'on_entitlements_changed')
on conflict (event_type, consumer) do update set handler_function = excluded.handler_function;

select cron.schedule('purge-deleted-contents', '27 9 * * *', 'select coaching.purge_deleted()');
