-- =============================================================================
-- Migración 3: roster (relación coach-atleta) + copias locales en identity y coaching
--
-- Idempotente. Escrituras solo por RPC, lecturas con RLS, anon sin acceso.
--
-- Orden de bloqueo: todo lo que cambia una relación bloquea primero la fila de
-- roster.entitlements del coach. Así dos altas a la vez no pasan el límite.
--
-- Fuera de esta migración, a propósito: congelar atletas al bajar de plan. Llega
-- con `billing`; el estado `frozen` ya existe.
-- =============================================================================

create schema if not exists roster;
revoke all on schema roster from public, anon;
grant usage on schema roster to authenticated;


-- =============================================================================
-- ROSTER: tablas
-- =============================================================================

-- Copia local de identity y coaching: de quién es el tenant y si está en el directorio.
create table if not exists roster.coaches (
  tenant_id     uuid        primary key,
  coach_user_id uuid        not null,
  is_listed     boolean     not null default false,
  updated_at    timestamptz not null default now()
);
create index if not exists coaches_user_idx on roster.coaches (coach_user_id);

-- Copia local de Billing. Los defaults son el plan Gratis (ADR-021) y valen para
-- todo coach nuevo hasta que billing mande CoachEntitlementsChanged.
create table if not exists roster.entitlements (
  tenant_id       uuid        primary key references roster.coaches (tenant_id) on delete cascade,
  plan_code       text        not null default 'free',
  max_athletes    integer     not null default 3 check (max_athletes >= 0),
  grace_until     timestamptz,
  source_event_id uuid,
  updated_at      timestamptz not null default now()
);

-- Un código por atleta, de un solo uso (ADR-045).
create table if not exists roster.invite_codes (
  id         uuid        primary key default gen_random_uuid(),
  tenant_id  uuid        not null references roster.coaches (tenant_id) on delete cascade,
  code       text        not null unique check (code ~ '^[0-9A-HJKMNP-TV-Z]{8}$'),
  label      text        check (char_length(label) between 1 and 60),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz,
  used_by    uuid,
  revoked_at timestamptz,
  constraint invite_codes_used_together check ((used_at is null) = (used_by is null)),
  constraint invite_codes_used_or_revoked check (used_at is null or revoked_at is null)
);
comment on column roster.invite_codes.label is 'Nota del coach para saber a quién se lo dio.';
create index if not exists invite_codes_tenant_idx on roster.invite_codes (tenant_id, created_at desc);

-- Una fila por coach y atleta: si regresa, se reactiva la misma.
create table if not exists roster.coaching_relationships (
  id              uuid        primary key default gen_random_uuid(),
  tenant_id       uuid        not null references roster.coaches (tenant_id) on delete cascade,
  coach_user_id   uuid        not null,
  athlete_user_id uuid        not null,
  status          text        not null check (status in ('active', 'frozen', 'ended')),
  started_at      timestamptz not null default now(),
  ended_at        timestamptz,
  ended_by        text        check (ended_by in ('coach', 'athlete', 'system')),
  deleted_at      timestamptz,
  version         integer     not null default 1,
  updated_at      timestamptz not null default now(),
  unique (tenant_id, athlete_user_id),
  constraint relationships_ended_together
    check ((status = 'ended') = (ended_at is not null) and (status = 'ended') = (ended_by is not null))
);
comment on column roster.coaching_relationships.version is
  'Sube con cada cambio y viaja en los eventos: un evento viejo que llega tarde no pisa a uno nuevo.';
create index if not exists relationships_tenant_status_idx
  on roster.coaching_relationships (tenant_id, status) where deleted_at is null;
create index if not exists relationships_athlete_idx
  on roster.coaching_relationships (athlete_user_id, status);
create index if not exists relationships_active_pair_idx
  on roster.coaching_relationships (coach_user_id, athlete_user_id) where status = 'active';

create table if not exists roster.coaching_requests (
  id              uuid        primary key default gen_random_uuid(),
  tenant_id       uuid        not null references roster.coaches (tenant_id) on delete cascade,
  athlete_user_id uuid        not null,
  message         text        check (char_length(message) <= 500),
  status          text        not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at      timestamptz not null default now(),
  decided_at      timestamptz,
  constraint requests_decided_together check ((status = 'pending') = (decided_at is null))
);
create unique index if not exists requests_one_pending_idx
  on roster.coaching_requests (tenant_id, athlete_user_id) where status = 'pending';
create index if not exists requests_tenant_idx on roster.coaching_requests (tenant_id, status, created_at desc);
create index if not exists requests_athlete_idx on roster.coaching_requests (athlete_user_id, created_at desc);

create table if not exists roster.outbox (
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
create index if not exists outbox_pending_idx on roster.outbox (created_at) where status = 'pending';

create table if not exists roster.inbox (
  event_id    uuid        primary key,
  event_type  text        not null,
  received_at timestamptz not null default now()
);

alter table roster.coaches                enable row level security;
alter table roster.entitlements           enable row level security;
alter table roster.invite_codes           enable row level security;
alter table roster.coaching_relationships enable row level security;
alter table roster.coaching_requests      enable row level security;
alter table roster.outbox                 enable row level security;  -- sin policies
alter table roster.inbox                  enable row level security;  -- sin policies

revoke all on all tables in schema roster from public, anon, authenticated, service_role;
grant select on roster.coaches, roster.entitlements, roster.invite_codes,
                roster.coaching_relationships, roster.coaching_requests to authenticated;


-- ---------- Policies de lectura ----------

drop policy if exists coaches_select on roster.coaches;
create policy coaches_select on roster.coaches
  for select to authenticated using (coach_user_id = (select auth.uid()));

drop policy if exists entitlements_select on roster.entitlements;
create policy entitlements_select on roster.entitlements
  for select to authenticated
  using (tenant_id in (select c.tenant_id from roster.coaches c where c.coach_user_id = (select auth.uid())));

drop policy if exists invite_codes_select on roster.invite_codes;
create policy invite_codes_select on roster.invite_codes
  for select to authenticated
  using (tenant_id in (select c.tenant_id from roster.coaches c where c.coach_user_id = (select auth.uid())));

-- El coach deja de ver a quien dio de baja; el atleta conserva la suya.
drop policy if exists relationships_select on roster.coaching_relationships;
create policy relationships_select on roster.coaching_relationships
  for select to authenticated
  using (
    athlete_user_id = (select auth.uid())
    or (deleted_at is null and tenant_id in (
      select c.tenant_id from roster.coaches c where c.coach_user_id = (select auth.uid())))
  );

drop policy if exists requests_select on roster.coaching_requests;
create policy requests_select on roster.coaching_requests
  for select to authenticated
  using (
    athlete_user_id = (select auth.uid())
    or tenant_id in (select c.tenant_id from roster.coaches c where c.coach_user_id = (select auth.uid()))
  );


-- =============================================================================
-- ROSTER: funciones internas (nadie las llama desde la app)
-- =============================================================================

-- Activa la relación si cabe en el plan. Quien llama ya bloqueó entitlements.
-- Devuelve: joined | already_joined | coach_full
create or replace function roster.activate_relationship(p_tenant_id uuid, p_athlete_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_coach   uuid;
  v_max     integer;
  v_status  text;
  v_rel     roster.coaching_relationships;
begin
  select status into v_status from roster.coaching_relationships
  where tenant_id = p_tenant_id and athlete_user_id = p_athlete_user_id for update;
  if v_status in ('active', 'frozen') then
    return 'already_joined';
  end if;

  select c.coach_user_id, e.max_athletes into strict v_coach, v_max
  from roster.coaches c join roster.entitlements e on e.tenant_id = c.tenant_id
  where c.tenant_id = p_tenant_id;
  if (select count(*) from roster.coaching_relationships
      where tenant_id = p_tenant_id and status = 'active') >= v_max then
    return 'coach_full';
  end if;

  insert into roster.coaching_relationships as r (tenant_id, coach_user_id, athlete_user_id, status)
  values (p_tenant_id, v_coach, p_athlete_user_id, 'active')
  on conflict (tenant_id, athlete_user_id) do update set
    status = 'active', started_at = now(), ended_at = null, ended_by = null,
    deleted_at = null, version = r.version + 1, updated_at = now()
  returning * into v_rel;

  insert into roster.outbox (event_type, tenant_id, payload)
  values ('AthleteJoinedRoster', p_tenant_id, jsonb_build_object(
    'relationship_id', v_rel.id, 'tenant_id', p_tenant_id, 'coach_user_id', v_coach,
    'athlete_user_id', p_athlete_user_id, 'status', 'active', 'version', v_rel.version));
  return 'joined';
end;
$$;

-- Termina la relación. Si la da de baja el coach, deja de verla (ADR-016).
create or replace function roster.finish_relationship(p_relationship_id uuid, p_ended_by text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rel roster.coaching_relationships;
begin
  update roster.coaching_relationships set
    status = 'ended', ended_at = now(), ended_by = p_ended_by,
    deleted_at = case when p_ended_by = 'coach' then now() end,
    version = version + 1, updated_at = now()
  where id = p_relationship_id and status <> 'ended'
  returning * into v_rel;
  if not found then
    raise exception 'La relación ya terminó' using errcode = '22023';
  end if;

  insert into roster.outbox (event_type, tenant_id, payload)
  values ('CoachingRelationshipEnded', v_rel.tenant_id, jsonb_build_object(
    'relationship_id', v_rel.id, 'tenant_id', v_rel.tenant_id, 'coach_user_id', v_rel.coach_user_id,
    'athlete_user_id', v_rel.athlete_user_id, 'status', 'ended', 'ended_by', p_ended_by,
    'version', v_rel.version));
end;
$$;

create or replace function roster.decide_request(p_request_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req roster.coaching_requests;
begin
  update roster.coaching_requests set status = p_status, decided_at = now()
  where id = p_request_id and status = 'pending'
  returning * into v_req;
  if not found then
    raise exception 'La solicitud ya se decidió' using errcode = '22023';
  end if;

  insert into roster.outbox (event_type, tenant_id, payload)
  select case p_status when 'accepted' then 'CoachingRequestAccepted' else 'CoachingRequestDeclined' end,
         v_req.tenant_id,
         jsonb_build_object('request_id', v_req.id, 'tenant_id', v_req.tenant_id,
           'coach_user_id', c.coach_user_id, 'athlete_user_id', v_req.athlete_user_id)
  from roster.coaches c where c.tenant_id = v_req.tenant_id;
end;
$$;


-- =============================================================================
-- ROSTER: RPC del coach
-- =============================================================================

create or replace function roster.create_invite_code(p_label text default null)
returns roster.invite_codes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_abc    constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';  -- sin I, L, O, U: se confunden
  v_bytes  bytea;
  v_code   text;
  v_row    roster.invite_codes;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform 1 from roster.entitlements where tenant_id = v_tenant for update;
  if not found then
    raise exception 'Tu perfil de coach se está preparando' using errcode = 'P0002';
  end if;
  if (select count(*) from roster.invite_codes
      where tenant_id = v_tenant and used_at is null and revoked_at is null and expires_at > now()) >= 50 then
    raise exception 'Tienes demasiados códigos sin usar' using errcode = '54000';
  end if;

  loop
    -- 40 bits al azar: se evitan los bytes fijos (versión y variante) del uuid.
    v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    select string_agg(substr(v_abc, (get_byte(v_bytes, i) & 31) + 1, 1), '') into v_code
    from unnest(array[0, 1, 2, 3, 4, 5, 10, 11]) i;

    insert into roster.invite_codes (tenant_id, code, label, expires_at)
    values (v_tenant, v_code, nullif(btrim(p_label), ''), now() + interval '7 days')
    on conflict (code) do nothing
    returning * into v_row;
    exit when found;
  end loop;

  insert into roster.outbox (event_type, tenant_id, payload)
  values ('InviteCodeGenerated', v_tenant, jsonb_build_object('tenant_id', v_tenant, 'invite_code_id', v_row.id));
  return v_row;
end;
$$;

create or replace function roster.revoke_invite_code(p_invite_code_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_row    roster.invite_codes;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_row from roster.invite_codes
  where id = p_invite_code_id and tenant_id = v_tenant for update;
  if not found then
    raise exception 'El código no existe' using errcode = 'P0002';
  end if;
  if v_row.used_at is not null or v_row.revoked_at is not null then
    raise exception 'El código ya se usó o se canceló' using errcode = '22023';
  end if;
  update roster.invite_codes set revoked_at = now() where id = v_row.id;
end;
$$;

create or replace function roster.accept_coaching_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_req    roster.coaching_requests;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform 1 from roster.entitlements where tenant_id = v_tenant for update;
  select * into v_req from roster.coaching_requests
  where id = p_request_id and tenant_id = v_tenant for update;
  if not found then
    raise exception 'La solicitud no existe' using errcode = 'P0002';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'La solicitud ya se decidió' using errcode = '22023';
  end if;
  if not identity.is_user_active(v_req.athlete_user_id) then
    raise exception 'La cuenta del atleta está desactivada' using errcode = '22023';
  end if;

  if roster.activate_relationship(v_tenant, v_req.athlete_user_id) = 'coach_full' then
    raise exception 'Llegaste al límite de atletas de tu plan' using errcode = '22023';
  end if;
  perform roster.decide_request(v_req.id, 'accepted');
end;
$$;

create or replace function roster.decline_coaching_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := identity.my_tenant_id();
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform 1 from roster.coaching_requests
  where id = p_request_id and tenant_id = v_tenant for update;
  if not found then
    raise exception 'La solicitud no existe' using errcode = 'P0002';
  end if;
  perform roster.decide_request(p_request_id, 'declined');
end;
$$;


-- =============================================================================
-- ROSTER: RPC del atleta
-- =============================================================================

-- Devuelve joined | already_joined | coach_full | invalid_code.
-- Un código malo NO lanza error a propósito: una excepción revertiría el conteo
-- de intentos y se podrían adivinar códigos sin límite. Tampoco dice si el código
-- no existe, venció o ya se usó.
create or replace function roster.join_with_invite_code(p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code   text;
  v_invite roster.invite_codes;
  v_coach  uuid;
  v_result text;
  v_req    uuid;
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not ops.check_rate_limit('join_code:' || auth.uid()::text, 10, 3600) then
    raise exception 'Demasiados intentos, espera una hora' using errcode = '54000';
  end if;

  -- Acepta minúsculas, espacios y guiones, y letras que se confunden.
  v_code := translate(regexp_replace(upper(coalesce(p_code, '')), '[^0-9A-Z]', '', 'g'), 'OIL', '011');

  select c.tenant_id, c.coach_user_id into v_invite.tenant_id, v_coach
  from roster.invite_codes i join roster.coaches c on c.tenant_id = i.tenant_id
  where i.code = v_code;
  if not found then
    return 'invalid_code';
  end if;

  perform 1 from roster.entitlements where tenant_id = v_invite.tenant_id for update;
  select * into v_invite from roster.invite_codes where code = v_code for update;
  if v_invite.used_at is not null or v_invite.revoked_at is not null
     or v_invite.expires_at <= now() or not identity.is_user_active(v_coach) then
    return 'invalid_code';
  end if;

  v_result := roster.activate_relationship(v_invite.tenant_id, auth.uid());
  if v_result = 'joined' then
    update roster.invite_codes set used_at = now(), used_by = auth.uid() where id = v_invite.id;
    -- Si tenía una solicitud abierta con este coach, queda aceptada.
    select id into v_req from roster.coaching_requests
    where tenant_id = v_invite.tenant_id and athlete_user_id = auth.uid() and status = 'pending';
    if found then
      perform roster.decide_request(v_req, 'accepted');
    end if;
  end if;
  return v_result;
end;
$$;

create or replace function roster.send_coaching_request(p_tenant_id uuid, p_message text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_coach roster.coaches;
  v_id    uuid;
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not ops.check_rate_limit('coaching_request:' || auth.uid()::text, 10, 86400) then
    raise exception 'Demasiadas solicitudes, intenta mañana' using errcode = '54000';
  end if;

  select * into v_coach from roster.coaches where tenant_id = p_tenant_id and is_listed;
  if not found or not identity.is_user_active(v_coach.coach_user_id) then
    raise exception 'Este coach no recibe solicitudes' using errcode = '22023';
  end if;
  if exists (select 1 from roster.coaching_relationships
             where tenant_id = p_tenant_id and athlete_user_id = auth.uid()
               and status in ('active', 'frozen')) then
    raise exception 'Ya eres atleta de este coach' using errcode = '22023';
  end if;

  insert into roster.coaching_requests (tenant_id, athlete_user_id, message)
  values (p_tenant_id, auth.uid(), nullif(btrim(p_message), ''))
  on conflict (tenant_id, athlete_user_id) where status = 'pending' do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'Ya tienes una solicitud abierta con este coach' using errcode = '23505';
  end if;

  insert into roster.outbox (event_type, tenant_id, payload)
  values ('CoachingRequestSent', p_tenant_id, jsonb_build_object(
    'request_id', v_id, 'tenant_id', p_tenant_id,
    'coach_user_id', v_coach.coach_user_id, 'athlete_user_id', auth.uid()));
  return v_id;
end;
$$;


-- ---------- RPC de coach o atleta ----------

create or replace function roster.end_relationship(p_relationship_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rel roster.coaching_relationships;
  v_by  text;
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_rel from roster.coaching_relationships where id = p_relationship_id;
  v_by := case when v_rel.tenant_id = identity.my_tenant_id() then 'coach'
               when v_rel.athlete_user_id = auth.uid() then 'athlete' end;
  if v_by is null then  -- mismo mensaje si no existe: no revela relaciones ajenas
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  perform 1 from roster.entitlements where tenant_id = v_rel.tenant_id for update;
  perform roster.finish_relationship(p_relationship_id, v_by);
end;
$$;


-- =============================================================================
-- ROSTER: handlers de eventos
-- =============================================================================

create or replace function roster.on_coach_role_granted(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into roster.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;

  insert into roster.coaches (tenant_id, coach_user_id)
  values (p_tenant_id, (p_payload ->> 'user_id')::uuid);
  insert into roster.entitlements (tenant_id) values (p_tenant_id);
end;
$$;

create or replace function roster.on_coach_listing_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into roster.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;

  update roster.coaches
  set is_listed = (p_event_type = 'CoachListed'), updated_at = now()
  where tenant_id = p_tenant_id;
end;
$$;

-- Cuenta desactivada: terminan sus relaciones como atleta y como coach, se cancelan
-- sus códigos y se cierran sus solicitudes abiertas.
create or replace function roster.on_user_deactivated(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (p_payload ->> 'user_id')::uuid;
  v_row  record;
begin
  insert into roster.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;

  perform 1 from roster.entitlements e
  where e.tenant_id in (
    select tenant_id from roster.coaches where coach_user_id = v_user
    union select tenant_id from roster.coaching_relationships where athlete_user_id = v_user
    union select tenant_id from roster.coaching_requests where athlete_user_id = v_user)
  order by e.tenant_id for update;

  for v_row in select id from roster.coaching_relationships
    where (athlete_user_id = v_user or coach_user_id = v_user) and status <> 'ended'
  loop
    perform roster.finish_relationship(v_row.id, 'system');
  end loop;

  for v_row in select r.id from roster.coaching_requests r
    join roster.coaches c on c.tenant_id = r.tenant_id
    where r.status = 'pending' and (r.athlete_user_id = v_user or c.coach_user_id = v_user)
  loop
    perform roster.decide_request(v_row.id, 'declined');
  end loop;

  update roster.invite_codes set revoked_at = now()
  where used_at is null and revoked_at is null
    and tenant_id in (select tenant_id from roster.coaches where coach_user_id = v_user);
end;
$$;

revoke all on all functions in schema roster from public, anon, authenticated, service_role;
grant execute on function
  roster.create_invite_code(text),
  roster.revoke_invite_code(uuid),
  roster.accept_coaching_request(uuid),
  roster.decline_coaching_request(uuid),
  roster.join_with_invite_code(text),
  roster.send_coaching_request(uuid, text),
  roster.end_relationship(uuid)
to authenticated;


-- ---------- Auditoría (sin el código ni los mensajes) ----------

create or replace trigger audit_relationships
  after insert or update on roster.coaching_relationships
  for each row execute function audit.record_change(
    'id', 'tenant_id', 'athlete_user_id', 'status', 'ended_by', 'deleted_at');
create or replace trigger audit_requests_status
  after update on roster.coaching_requests
  for each row when (old.status is distinct from new.status)
  execute function audit.record_change('id', 'tenant_id', 'athlete_user_id', 'status');
create or replace trigger audit_invite_codes
  after update on roster.invite_codes
  for each row execute function audit.record_change('id', 'tenant_id', 'used_by', 'revoked_at');
create or replace trigger audit_entitlements
  after update on roster.entitlements
  for each row execute function audit.record_change('tenant_id', 'plan_code', 'max_athletes', 'grace_until');


-- =============================================================================
-- COACHING: mantiene su copia de la relación
-- =============================================================================

alter table coaching.athlete_access add column if not exists version integer not null default 0;

create or replace function coaching.on_relationship_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into coaching.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;

  insert into coaching.athlete_access as a (tenant_id, athlete_user_id, status, version)
  values (p_tenant_id, (p_payload ->> 'athlete_user_id')::uuid,
          p_payload ->> 'status', (p_payload ->> 'version')::integer)
  on conflict (tenant_id, athlete_user_id) do update set
    status = excluded.status, version = excluded.version, updated_at = now()
  where a.version < excluded.version;
end;
$$;
revoke all on function coaching.on_relationship_changed(uuid, text, uuid, jsonb)
  from public, anon, authenticated, service_role;


-- =============================================================================
-- IDENTITY: copia de la relación, para ver nombre y foto (ADR-043)
-- =============================================================================

create table if not exists identity.inbox (
  event_id    uuid        primary key,
  event_type  text        not null,
  received_at timestamptz not null default now()
);

create table if not exists identity.athlete_access (
  tenant_id       uuid        not null,
  coach_user_id   uuid        not null,
  athlete_user_id uuid        not null,
  status          text        not null check (status in ('active', 'frozen', 'ended')),
  version         integer     not null,
  updated_at      timestamptz not null default now(),
  primary key (tenant_id, athlete_user_id)
);
create index if not exists athlete_access_coach_idx
  on identity.athlete_access (coach_user_id) where status in ('active', 'frozen');
create index if not exists athlete_access_athlete_idx
  on identity.athlete_access (athlete_user_id) where status in ('active', 'frozen');

-- Quien manda una solicitud deja ver su nombre y foto a ese coach mientras esté abierta.
create table if not exists identity.request_access (
  request_id      uuid        primary key,
  coach_user_id   uuid        not null,
  athlete_user_id uuid        not null,
  is_open         boolean     not null
);
create index if not exists request_access_coach_idx
  on identity.request_access (coach_user_id) where is_open;

alter table identity.inbox          enable row level security;  -- sin policies
alter table identity.athlete_access enable row level security;  -- sin policies: solo por RPC
alter table identity.request_access enable row level security;  -- sin policies: solo por RPC
revoke all on identity.inbox, identity.athlete_access, identity.request_access
  from public, anon, authenticated, service_role;

create or replace function identity.on_relationship_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into identity.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;

  insert into identity.athlete_access as a
    (tenant_id, coach_user_id, athlete_user_id, status, version)
  values (p_tenant_id, (p_payload ->> 'coach_user_id')::uuid, (p_payload ->> 'athlete_user_id')::uuid,
          p_payload ->> 'status', (p_payload ->> 'version')::integer)
  on conflict (tenant_id, athlete_user_id) do update set
    coach_user_id = excluded.coach_user_id, status = excluded.status,
    version = excluded.version, updated_at = now()
  where a.version < excluded.version;
end;
$$;

-- Cerrada gana siempre: si "enviada" llega después de "decidida", no la reabre.
create or replace function identity.on_request_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into identity.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;

  insert into identity.request_access as r (request_id, coach_user_id, athlete_user_id, is_open)
  values ((p_payload ->> 'request_id')::uuid, (p_payload ->> 'coach_user_id')::uuid,
          (p_payload ->> 'athlete_user_id')::uuid, p_event_type = 'CoachingRequestSent')
  on conflict (request_id) do update set is_open = r.is_open and excluded.is_open;
end;
$$;

-- SECURITY DEFINER porque RLS no limita columnas: estas funciones solo devuelven
-- los datos que tocan, nunca el perfil completo.
create or replace function identity.list_my_athletes()
returns table (tenant_id uuid, user_id uuid, full_name text, avatar_path text,
               contact_whatsapp text, status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if identity.my_tenant_id() is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
  select a.tenant_id, p.user_id, p.full_name, p.avatar_path, p.contact_whatsapp, a.status
  from identity.athlete_access a
  join identity.profiles p on p.user_id = a.athlete_user_id
  where a.coach_user_id = auth.uid() and a.status in ('active', 'frozen')
  order by p.full_name, p.user_id;
end;
$$;

create or replace function identity.list_my_coaches()
returns table (tenant_id uuid, user_id uuid, full_name text, avatar_path text, status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
  select a.tenant_id, p.user_id, p.full_name, p.avatar_path, a.status
  from identity.athlete_access a
  join identity.profiles p on p.user_id = a.coach_user_id
  where a.athlete_user_id = auth.uid() and a.status in ('active', 'frozen')
  order by p.full_name, p.user_id;
end;
$$;

create or replace function identity.list_my_requesters()
returns table (request_id uuid, user_id uuid, full_name text, avatar_path text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if identity.my_tenant_id() is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
  select r.request_id, p.user_id, p.full_name, p.avatar_path
  from identity.request_access r
  join identity.profiles p on p.user_id = r.athlete_user_id
  where r.coach_user_id = auth.uid() and r.is_open
  order by p.full_name, p.user_id;
end;
$$;

revoke all on function
  identity.on_relationship_changed(uuid, text, uuid, jsonb),
  identity.on_request_changed(uuid, text, uuid, jsonb),
  identity.list_my_athletes(), identity.list_my_coaches(), identity.list_my_requesters()
from public, anon, authenticated, service_role;
grant execute on function
  identity.list_my_athletes(), identity.list_my_coaches(), identity.list_my_requesters()
to authenticated;


-- =============================================================================
-- Registro de handlers
-- =============================================================================

insert into ops.event_handlers (event_type, consumer, handler_function) values
  ('CoachRoleGranted',          'roster',   'on_coach_role_granted'),
  ('CoachListed',               'roster',   'on_coach_listing_changed'),
  ('CoachUnlisted',             'roster',   'on_coach_listing_changed'),
  ('UserDeactivated',           'roster',   'on_user_deactivated'),
  ('AthleteJoinedRoster',       'coaching', 'on_relationship_changed'),
  ('CoachingRelationshipEnded', 'coaching', 'on_relationship_changed'),
  ('AthleteJoinedRoster',       'identity', 'on_relationship_changed'),
  ('CoachingRelationshipEnded', 'identity', 'on_relationship_changed'),
  ('CoachingRequestSent',       'identity', 'on_request_changed'),
  ('CoachingRequestAccepted',   'identity', 'on_request_changed'),
  ('CoachingRequestDeclined',   'identity', 'on_request_changed')
on conflict (event_type, consumer) do update set handler_function = excluded.handler_function;
