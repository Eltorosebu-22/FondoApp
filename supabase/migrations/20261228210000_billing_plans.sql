-- =============================================================================
-- Migración 9: billing, parte 1 (planes, cortesías, límites y congelar atletas)
--
-- Idempotente. Escrituras solo por RPC, lecturas con RLS, anon sin acceso.
--
-- `billing` decide qué plan tiene un coach y lo avisa con `CoachEntitlementsChanged`.
-- `roster` y `training` guardan su copia del límite; `roster` congela o descongela
-- (ADR-051). Nada de esto borra datos.
--
-- No hay plan gratis. Un coach empieza "sin plan" y solo puede ver, hasta que inicia su
-- prueba de 30 días con tarjeta, paga, o el admin le regala un plan.
--
-- Fuera de esta migración, a propósito: Stripe, la prueba, cupones y recomendaciones (parte 2).
-- =============================================================================

create schema if not exists billing;
revoke all on schema billing from public, anon;
grant usage on schema billing to authenticated;


-- =============================================================================
-- Tablas
-- =============================================================================

-- Precios con IVA incluido. null en max_workouts = sin límite. `none` = sin plan, no se vende.
create table if not exists billing.plans (
  code                text        primary key check (code ~ '^[a-z_]+$'),
  name                text        not null,
  position            smallint    not null unique,
  max_athletes        integer     not null check (max_athletes >= 0),
  max_workouts        integer     check (max_workouts >= 0),
  max_ai_drafts_month integer     not null default 0,
  price_month_cents   integer     not null check (price_month_cents >= 0),
  price_year_cents    integer     not null check (price_year_cents >= 0),
  currency            text        not null default 'MXN',
  is_active           boolean     not null default true,
  updated_at          timestamptz not null default now()
);
insert into billing.plans (code, name, position, max_athletes, max_workouts, max_ai_drafts_month, price_month_cents, price_year_cents, is_active) values
  ('none',    'Sin plan', 0, 0,   0,    0,   0,     0,      false),
  ('starter', 'Starter',  1, 15,  null, 15,  24900, 249000, true),
  ('pro',     'Pro',      2, 40,  null, 40,  54900, 549000, true),
  ('elite',   'Elite',    3, 100, null, 100, 74900, 749000, true)
on conflict (code) do nothing;

create table if not exists billing.coaches (
  tenant_id     uuid primary key,
  coach_user_id uuid not null
);
create index if not exists coaches_user_idx on billing.coaches (coach_user_id);

-- Plan vigente de cada coach. Lo calcula refresh_entitlements().
create table if not exists billing.entitlements (
  tenant_id    uuid        primary key references billing.coaches (tenant_id) on delete cascade,
  plan_code    text        not null default 'none' references billing.plans (code),
  source       text        not null default 'none' check (source in ('none', 'courtesy', 'trial', 'subscription')),
  max_athletes integer     not null,
  max_workouts integer,
  ends_at      timestamptz,
  version      integer     not null default 1,
  updated_at   timestamptz not null default now()
);

-- Plan regalado por el admin, siempre con fecha de fin. Las cerradas quedan como historial.
create table if not exists billing.courtesies (
  id         uuid        primary key default gen_random_uuid(),
  tenant_id  uuid        not null references billing.coaches (tenant_id) on delete cascade,
  plan_code  text        not null references billing.plans (code) check (plan_code <> 'none'),
  ends_at    timestamptz not null,
  note       text        check (char_length(note) between 1 and 200),
  granted_by uuid        not null,
  created_at timestamptz not null default now(),
  closed_at  timestamptz
);
create unique index if not exists courtesies_open_idx on billing.courtesies (tenant_id) where closed_at is null;
create index if not exists courtesies_ends_idx on billing.courtesies (ends_at) where closed_at is null;
create index if not exists courtesies_tenant_idx on billing.courtesies (tenant_id, created_at desc);

create table if not exists billing.outbox (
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
create index if not exists outbox_pending_idx on billing.outbox (created_at) where status = 'pending';

create table if not exists billing.inbox (
  event_id    uuid        primary key,
  event_type  text        not null,
  received_at timestamptz not null default now()
);


-- =============================================================================
-- RLS
-- =============================================================================

alter table billing.plans        enable row level security;
alter table billing.coaches      enable row level security;
alter table billing.entitlements enable row level security;
alter table billing.courtesies   enable row level security;
alter table billing.outbox       enable row level security;  -- sin policies
alter table billing.inbox        enable row level security;  -- sin policies
revoke all on all tables in schema billing from public, anon, authenticated, service_role;
grant select on billing.plans, billing.coaches, billing.entitlements, billing.courtesies to authenticated;

drop policy if exists plans_select on billing.plans;
create policy plans_select on billing.plans
  for select to authenticated using (is_active or (select identity.is_admin()));

drop policy if exists coaches_select on billing.coaches;
create policy coaches_select on billing.coaches
  for select to authenticated using (coach_user_id = (select auth.uid()) or (select identity.is_admin()));

drop policy if exists entitlements_select on billing.entitlements;
create policy entitlements_select on billing.entitlements
  for select to authenticated using (
    tenant_id in (select c.tenant_id from billing.coaches c where c.coach_user_id = (select auth.uid()))
    or (select identity.is_admin()));

-- Solo el admin: la nota es interna. El coach ve su plan y fecha en `entitlements`.
drop policy if exists courtesies_select on billing.courtesies;
create policy courtesies_select on billing.courtesies
  for select to authenticated using ((select identity.is_admin()));


-- =============================================================================
-- BILLING: funciones
-- =============================================================================

-- Calcula el plan vigente y avisa solo si algo cambió.
create or replace function billing.refresh_entitlements(p_tenant_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_now    billing.entitlements;
  v_plan   billing.plans;
  v_source text := 'none';
  v_ends   timestamptz;
  v_code   text := 'none';
begin
  select * into v_now from billing.entitlements where tenant_id = p_tenant_id for update;
  if not found then
    raise exception 'El coach todavía no existe en billing' using errcode = 'P0002';
  end if;
  select c.plan_code, 'courtesy', c.ends_at into v_code, v_source, v_ends
  from billing.courtesies c where c.tenant_id = p_tenant_id and c.closed_at is null and c.ends_at > now();
  if not found then
    v_code := 'none'; v_source := 'none'; v_ends := null;
  end if;
  select * into strict v_plan from billing.plans where code = v_code;

  if (v_now.plan_code, v_now.source, v_now.max_athletes, v_now.max_workouts, v_now.ends_at)
     is not distinct from (v_code, v_source, v_plan.max_athletes, v_plan.max_workouts, v_ends) then
    return;
  end if;
  update billing.entitlements set
    plan_code = v_code, source = v_source, max_athletes = v_plan.max_athletes,
    max_workouts = v_plan.max_workouts, ends_at = v_ends, version = version + 1, updated_at = now()
  where tenant_id = p_tenant_id returning * into v_now;

  insert into billing.outbox (event_type, tenant_id, payload)
  values ('CoachEntitlementsChanged', p_tenant_id, jsonb_build_object(
    'tenant_id', p_tenant_id, 'plan_code', v_code, 'max_athletes', v_plan.max_athletes,
    'max_workouts', v_plan.max_workouts, 'version', v_now.version));
end;
$$;

-- El admin regala un plan con fecha de fin. Si ya había una cortesía, la reemplaza.
create or replace function billing.grant_courtesy(
  p_tenant_id uuid, p_plan_code text, p_ends_at timestamptz, p_note text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_open billing.courtesies;
  v_id   uuid;
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform 1 from billing.entitlements where tenant_id = p_tenant_id for update;
  if not found then
    raise exception 'El coach no existe' using errcode = 'P0002';
  end if;
  if not exists (select 1 from billing.plans where code = p_plan_code and code <> 'none' and is_active) then
    raise exception 'El plan no existe' using errcode = '22023';
  end if;
  if p_ends_at is null or p_ends_at <= now() or p_ends_at > now() + interval '2 years' then
    raise exception 'La fecha de fin debe ser futura y de máximo 2 años' using errcode = '22023';
  end if;
  if char_length(btrim(p_note)) > 200 then
    raise exception 'La nota es muy larga' using errcode = '22023';
  end if;

  select * into v_open from billing.courtesies where tenant_id = p_tenant_id and closed_at is null;
  if v_open.plan_code = p_plan_code and v_open.ends_at = p_ends_at then return v_open.id; end if;  -- reintento
  update billing.courtesies set closed_at = now() where id = v_open.id;
  insert into billing.courtesies (tenant_id, plan_code, ends_at, note, granted_by)
  values (p_tenant_id, p_plan_code, p_ends_at, nullif(btrim(p_note), ''), auth.uid()) returning id into v_id;
  perform billing.refresh_entitlements(p_tenant_id);
  return v_id;
end;
$$;

create or replace function billing.end_courtesy(p_tenant_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform 1 from billing.entitlements where tenant_id = p_tenant_id for update;
  if not found then
    raise exception 'El coach no existe' using errcode = 'P0002';
  end if;
  update billing.courtesies set closed_at = now() where tenant_id = p_tenant_id and closed_at is null;
  perform billing.refresh_entitlements(p_tenant_id);
end;
$$;

-- Cada hora: cierra las vencidas y deja a cada coach con el plan que le toca.
create or replace function billing.expire_courtesies()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid;
begin
  for v_tenant in
    select tenant_id from billing.courtesies where closed_at is null and ends_at <= now() order by tenant_id
  loop
    -- Mismo orden de bloqueo que el admin: primero el coach, después la cortesía.
    perform 1 from billing.entitlements where tenant_id = v_tenant for update;
    update billing.courtesies set closed_at = now()
    where tenant_id = v_tenant and closed_at is null and ends_at <= now();
    perform billing.refresh_entitlements(v_tenant);
  end loop;
end;
$$;

create or replace function billing.on_coach_role_granted(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into billing.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;
  insert into billing.coaches (tenant_id, coach_user_id) values (p_tenant_id, (p_payload ->> 'user_id')::uuid);
  insert into billing.entitlements (tenant_id, max_athletes, max_workouts)
  select p_tenant_id, max_athletes, max_workouts from billing.plans where code = 'none';
end;
$$;

-- Coaches que ya existían.
insert into billing.coaches (tenant_id, coach_user_id) select tenant_id, coach_user_id from roster.coaches
on conflict do nothing;
insert into billing.entitlements (tenant_id, max_athletes, max_workouts)
select c.tenant_id, p.max_athletes, p.max_workouts from billing.coaches c cross join billing.plans p where p.code = 'none'
on conflict do nothing;

revoke all on all functions in schema billing from public, anon, authenticated, service_role;
grant execute on function
  billing.grant_courtesy(uuid, text, timestamptz, text),
  billing.end_courtesy(uuid)
to authenticated;

create or replace trigger audit_courtesies
  after insert or update on billing.courtesies
  for each row execute function audit.record_change('id', 'tenant_id', 'plan_code', 'ends_at', 'closed_at');
create or replace trigger audit_plans
  after insert or update on billing.plans
  for each row execute function audit.record_change('code', 'max_athletes', 'max_workouts', 'price_month_cents', 'price_year_cents', 'is_active');

select cron.schedule('expire-courtesies', '7 * * * *', 'select billing.expire_courtesies()');


-- =============================================================================
-- ROSTER: congelar y elegir
-- =============================================================================

-- Ya no se empieza en Gratis: sin plan caben 0 atletas (reemplaza el inicio de ADR-045).
alter table roster.entitlements alter column plan_code set default 'none';
alter table roster.entitlements alter column max_athletes set default 0;
update roster.entitlements set plan_code = 'none', max_athletes = 0 where plan_code = 'free';
alter table roster.entitlements add column if not exists version integer not null default 1;
alter table roster.entitlements add column if not exists keep_athletes uuid[] not null default '{}';
alter table roster.entitlements add column if not exists choice_until timestamptz;
comment on column roster.entitlements.keep_athletes is 'A quiénes conservar activos si baja de plan. Los elige antes el coach.';
comment on column roster.entitlements.choice_until is
  'Si bajó sin haber elegido: hasta cuándo puede elegir, una sola vez. null = ya no puede.';

create or replace function roster.set_relationship_status(p_relationship_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_rel roster.coaching_relationships;
begin
  update roster.coaching_relationships set status = p_status, version = version + 1, updated_at = now()
  where id = p_relationship_id and status in ('active', 'frozen') and status <> p_status
  returning * into v_rel;
  if not found then return; end if;
  insert into roster.outbox (event_type, tenant_id, payload)
  values ('CoachingRelationshipStatusChanged', v_rel.tenant_id, jsonb_build_object(
    'relationship_id', v_rel.id, 'tenant_id', v_rel.tenant_id, 'coach_user_id', v_rel.coach_user_id,
    'athlete_user_id', v_rel.athlete_user_id, 'status', p_status, 'version', v_rel.version));
end;
$$;

-- Cambió el plan. Si sobran, congela; si hay lugar, descongela a los que quepan. Primero
-- los que eligió el coach y después los más recientes.
create or replace function roster.on_entitlements_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ent roster.entitlements;
  v_max integer := (p_payload ->> 'max_athletes')::integer;
  v_up  boolean;
  v_was uuid[];
  v_row record;
begin
  insert into roster.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;

  select * into v_ent from roster.entitlements where tenant_id = p_tenant_id for update;
  if not found then
    raise exception 'El coach todavía no existe en roster';  -- se reintenta
  end if;
  if v_ent.version >= (p_payload ->> 'version')::integer then return; end if;  -- evento viejo
  update roster.entitlements set
    plan_code = p_payload ->> 'plan_code', max_athletes = v_max,
    version = (p_payload ->> 'version')::integer, source_event_id = p_event_id, updated_at = now()
  where tenant_id = p_tenant_id;
  if v_ent.max_athletes = v_max then return; end if;
  v_up := v_max > v_ent.max_athletes;

  v_was := array(select athlete_user_id from roster.coaching_relationships
                 where tenant_id = p_tenant_id and status = 'active');

  for v_row in
    select r.id, row_number() over (order by
        (v_up and r.status = 'active') desc,  -- al subir nadie pierde su lugar
        (r.athlete_user_id = any (v_ent.keep_athletes)) desc, r.started_at desc, r.id) <= v_max as fits
    from roster.coaching_relationships r
    where r.tenant_id = p_tenant_id and (r.status = 'active' or (v_up and r.status = 'frozen'))
  loop
    perform roster.set_relationship_status(v_row.id, case when v_row.fits then 'active' else 'frozen' end);
  end loop;

  -- Sin plan: se recuerda a quiénes tenía activos, para que al pagar vuelva como estaba.
  if v_max = 0 then
    update roster.entitlements set choice_until = null,
      keep_athletes = case when cardinality(keep_athletes) = 0 then v_was else keep_athletes end
    where tenant_id = p_tenant_id;
    return;
  end if;
  update roster.entitlements set
    keep_athletes = '{}',
    choice_until = case when cardinality(v_ent.keep_athletes) not between 1 and v_max and exists (
      select 1 from roster.coaching_relationships r where r.tenant_id = p_tenant_id and r.status = 'frozen')
      then now() + interval '7 days' end
  where tenant_id = p_tenant_id;
end;
$$;

-- El coach elige quiénes siguen activos.
--   * Antes de bajar de plan: se guarda y se aplica cuando baje. Puede cambiarlo.
--   * Si ya bajó sin elegir: se aplica al momento, una sola vez, en los primeros 7 días.
--   * Después ya no: un congelado entra cuando un activo termina (evita rotar atletas).
create or replace function roster.choose_active_athletes(p_athlete_user_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_ent    roster.entitlements;
  v_ids    uuid[];
  v_row    record;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_ent from roster.entitlements where tenant_id = v_tenant for update;
  if not found then
    raise exception 'Tu perfil de coach se está preparando' using errcode = 'P0002';
  end if;
  v_ids := array(select distinct i from unnest(p_athlete_user_ids) i);
  if p_athlete_user_ids is null or cardinality(v_ids) > 1000 or exists (
      select 1 from unnest(v_ids) i where not exists (
        select 1 from roster.coaching_relationships r
        where r.tenant_id = v_tenant and r.athlete_user_id = i and r.status in ('active', 'frozen'))) then
    raise exception 'Uno de ellos no es tu atleta' using errcode = '22023';
  end if;

  if v_ent.choice_until > now() then
    if cardinality(v_ids) not between 1 and v_ent.max_athletes then
      raise exception 'Elige de 1 a % atletas', v_ent.max_athletes using errcode = '22023';
    end if;
    for v_row in select r.id, r.athlete_user_id = any (v_ids) as stays from roster.coaching_relationships r
      where r.tenant_id = v_tenant and r.status in ('active', 'frozen') order by r.id
    loop
      perform roster.set_relationship_status(v_row.id, case when v_row.stays then 'active' else 'frozen' end);
    end loop;
    update roster.entitlements set choice_until = null, updated_at = now() where tenant_id = v_tenant;
  elsif exists (select 1 from roster.coaching_relationships where tenant_id = v_tenant and status = 'frozen') then
    raise exception 'Podrás activar a otro cuando uno termine contigo o subas de plan' using errcode = '22023';
  else
    update roster.entitlements set keep_athletes = v_ids, updated_at = now() where tenant_id = v_tenant;
  end if;
end;
$$;

-- Activa a un congelado si hay lugar en el plan.
create or replace function roster.unfreeze_athlete(p_athlete_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_max    integer;
  v_rel    roster.coaching_relationships;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select max_athletes into v_max from roster.entitlements where tenant_id = v_tenant for update;
  select * into v_rel from roster.coaching_relationships
  where tenant_id = v_tenant and athlete_user_id = p_athlete_user_id and status <> 'ended';
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_rel.status = 'active' then return; end if;  -- reintento
  if (select count(*) from roster.coaching_relationships where tenant_id = v_tenant and status = 'active') >= v_max then
    raise exception 'Llegaste al límite de atletas de tu plan' using errcode = '54000';
  end if;
  perform roster.set_relationship_status(v_rel.id, 'active');
end;
$$;

-- Sin plan no se invita a nadie. PT402: la API responde 402 y la app sabe qué mostrar.
create or replace function roster.require_plan()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from roster.entitlements where tenant_id = new.tenant_id and plan_code = 'none') then
    raise exception 'Tu cuenta no tiene un plan activo' using errcode = 'PT402';
  end if;
  return new;
end;
$$;
create or replace trigger invite_codes_require_plan
  before insert on roster.invite_codes for each row execute function roster.require_plan();

revoke all on function roster.require_plan(), roster.set_relationship_status(uuid, text),
  roster.on_entitlements_changed(uuid, text, uuid, jsonb),
  roster.choose_active_athletes(uuid[]), roster.unfreeze_athlete(uuid)
from public, anon, authenticated, service_role;
grant execute on function roster.choose_active_athletes(uuid[]), roster.unfreeze_athlete(uuid) to authenticated;


-- =============================================================================
-- TRAINING: copia del límite. Las rutinas que sobran no se borran; solo no crea nuevas.
-- Sin plan, el coach ve todo lo suyo pero no crea ni cambia nada.
-- =============================================================================

alter table training.entitlements add column if not exists version integer not null default 1;
alter table training.entitlements add column if not exists plan_code text not null default 'none';
alter table training.entitlements alter column max_workouts set default 0;
update training.entitlements set max_workouts = 0 where plan_code = 'none';

create or replace function training.check_plan(p_tenant uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from training.entitlements where tenant_id = p_tenant and plan_code = 'none') then
    raise exception 'Tu cuenta no tiene un plan activo' using errcode = 'PT402';
  end if;
end;
$$;

-- Igual que en la migración 4, más la revisión del plan. La usan todos los "crear".
create or replace function training.creation_scope(p_for_afondo boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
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
  perform training.check_plan(v_tenant);
  return v_tenant;
end;
$$;

-- Cambios a lo que ya existe. Las tareas del sistema (sin usuario) no pasan por aquí.
create or replace function training.require_plan()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.tenant_id is not null then perform training.check_plan(new.tenant_id); end if;
  return new;
end;
$$;
create or replace trigger workouts_require_plan before update on training.workouts
  for each row when (auth.uid() is not null) execute function training.require_plan();
create or replace trigger exercises_require_plan before update on training.exercises
  for each row when (auth.uid() is not null) execute function training.require_plan();
create or replace trigger formats_require_plan before update on training.workout_formats
  for each row when (auth.uid() is not null) execute function training.require_plan();

create or replace function training.on_entitlements_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into training.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;
  if not exists (select 1 from training.entitlements where tenant_id = p_tenant_id) then
    raise exception 'El coach todavía no existe en training';  -- se reintenta
  end if;
  update training.entitlements set
    plan_code = p_payload ->> 'plan_code', max_workouts = (p_payload ->> 'max_workouts')::integer,
    version = (p_payload ->> 'version')::integer, updated_at = now()
  where tenant_id = p_tenant_id and version < (p_payload ->> 'version')::integer;
end;
$$;
revoke all on function training.check_plan(uuid), training.creation_scope(boolean), training.require_plan(),
  training.on_entitlements_changed(uuid, text, uuid, jsonb)
from public, anon, authenticated, service_role;


insert into ops.event_handlers (event_type, consumer, handler_function) values
  ('CoachRoleGranted',                  'billing',  'on_coach_role_granted'),
  ('CoachEntitlementsChanged',          'roster',   'on_entitlements_changed'),
  ('CoachEntitlementsChanged',          'training', 'on_entitlements_changed'),
  ('CoachingRelationshipStatusChanged', 'coaching', 'on_relationship_changed'),
  ('CoachingRelationshipStatusChanged', 'identity', 'on_relationship_changed'),
  ('CoachingRelationshipStatusChanged', 'training', 'on_relationship_changed'),
  ('CoachingRelationshipStatusChanged', 'delivery', 'on_relationship_changed')
on conflict (event_type, consumer) do update set handler_function = excluded.handler_function;
