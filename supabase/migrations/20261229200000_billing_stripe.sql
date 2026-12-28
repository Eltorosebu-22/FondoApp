-- =============================================================================
-- Migración 10: billing, parte 2 (Stripe: prueba, suscripción, pagos y códigos)
--
-- Idempotente. La base nunca llama a Stripe: lo hacen las Edge Functions con service_role,
-- y aquí queda el resultado. De la tarjeta solo se guarda la huella que da Stripe
-- (un identificador), nunca el número.
--
-- Cómo entra un cambio de Stripe:
--   1. `stripe-webhook` verifica la firma y guarda el aviso con receive_stripe_event().
--   2. El worker lo toma, pide a Stripe la suscripción como está AHORA y llama a
--      sync_subscription(). Los avisos llegan en desorden; por eso no se usa su contenido.
--   3. refresh_entitlements() recalcula el plan y avisa a roster y training.
--
-- Reglas: ADR-051 y ADR-052.
-- =============================================================================

create extension if not exists pg_net with schema extensions;
grant usage on schema billing to service_role;


-- =============================================================================
-- Tablas
-- =============================================================================

-- Precios creados en Stripe. Uno viejo se conserva inactivo: hay quien sigue pagándolo.
create table if not exists billing.plan_prices (
  stripe_price_id text    primary key,
  plan_code       text    not null references billing.plans (code) check (plan_code <> 'none'),
  bill_interval   text    not null check (bill_interval in ('month', 'year')),
  amount_cents    integer not null check (amount_cents > 0),
  is_active       boolean not null default true
);
create unique index if not exists plan_prices_active_idx on billing.plan_prices (plan_code, bill_interval) where is_active;

create table if not exists billing.customers (
  tenant_id          uuid primary key references billing.coaches (tenant_id),
  stripe_customer_id text not null unique
);

-- Códigos de recomendación. `owner_name` es quien recomienda; no necesita cuenta.
create table if not exists billing.referral_codes (
  code             text        primary key check (code ~ '^[A-Z0-9]{4,20}$'),
  owner_name       text        not null check (char_length(btrim(owner_name)) between 1 and 80),
  percent_off      integer     check (percent_off between 1 and 90),
  amount_off_cents integer     check (amount_off_cents >= 100),
  max_uses         integer     not null check (max_uses between 1 and 10000),
  expires_at       timestamptz not null,
  is_active        boolean     not null default true,
  created_at       timestamptz not null default now(),
  check (num_nonnulls(percent_off, amount_off_cents) = 1)
);

-- Lo que el coach aceptó: monto, periodicidad y fecha del cobro. Es la prueba del consentimiento.
create table if not exists billing.consents (
  id              uuid        primary key default gen_random_uuid(),
  tenant_id       uuid        not null references billing.coaches (tenant_id),
  user_id         uuid        not null,
  kind            text        not null check (kind in ('trial', 'purchase', 'change')),
  plan_code       text        not null references billing.plans (code),
  bill_interval   text        not null check (bill_interval in ('month', 'year')),
  amount_cents    integer     not null,
  discount_cents  integer     not null default 0,
  referral_code   text        references billing.referral_codes (code),
  first_charge_at timestamptz not null,
  terms_version   text        not null check (char_length(terms_version) between 1 and 40),
  accepted_at     timestamptz not null default now()
);
create index if not exists consents_tenant_idx on billing.consents (tenant_id, accepted_at desc);

create table if not exists billing.subscriptions (
  stripe_subscription_id text        primary key,
  tenant_id              uuid        not null references billing.coaches (tenant_id),
  consent_id             uuid        references billing.consents (id),
  plan_code              text        not null references billing.plans (code),
  bill_interval          text        not null check (bill_interval in ('month', 'year')),
  status                 text        not null check (status in ('incomplete', 'incomplete_expired', 'trialing',
                                       'active', 'past_due', 'canceled', 'unpaid', 'paused')),
  trial_ends_at          timestamptz,
  current_period_end     timestamptz,
  cancel_at_period_end   boolean     not null default false,
  next_plan_code         text        references billing.plans (code),
  next_bill_interval     text        check (next_bill_interval in ('month', 'year')),
  grace_until            timestamptz,
  rejected_reason        text        check (rejected_reason in ('card_already_used', 'already_subscribed')),
  disputed_at            timestamptz,
  dispute_cleared_at     timestamptz,
  cancel_requested_at    timestamptz,
  synced_at              timestamptz not null,
  created_at             timestamptz not null default now()
);
create unique index if not exists subscriptions_open_idx on billing.subscriptions (tenant_id)
  where status in ('trialing', 'active', 'past_due') and rejected_reason is null and disputed_at is null;
create index if not exists subscriptions_tenant_idx on billing.subscriptions (tenant_id, created_at desc);

-- Movimientos. No se editan ni se borran.
create table if not exists billing.subscription_ledger (
  id                     uuid        primary key default gen_random_uuid(),
  tenant_id              uuid        not null references billing.coaches (tenant_id),
  stripe_subscription_id text        not null references billing.subscriptions (stripe_subscription_id),
  kind                   text        not null check (kind in ('paid', 'failed', 'refunded', 'disputed')),
  external_key           text        not null unique,
  stripe_invoice_id      text,
  amount_cents           integer     not null check (amount_cents >= 0),
  occurred_at            timestamptz not null,
  created_at             timestamptz not null default now()
);
create index if not exists ledger_tenant_idx on billing.subscription_ledger (tenant_id, occurred_at desc);

-- Una prueba por cuenta y una por tarjeta.
create table if not exists billing.trials (
  tenant_id  uuid        primary key references billing.coaches (tenant_id),
  started_at timestamptz not null default now()
);
create table if not exists billing.trial_cards (
  fingerprint text        primary key,
  tenant_id   uuid        not null references billing.coaches (tenant_id),
  used_at     timestamptz not null default now()
);

-- Un código por coach en la vida. Cuenta como traído al llenarse paid_at (su primer pago).
create table if not exists billing.referral_redemptions (
  tenant_id    uuid        primary key references billing.coaches (tenant_id),
  code         text        not null references billing.referral_codes (code),
  created_at   timestamptz not null default now(),
  paid_at      timestamptz,
  amount_cents integer
);
create index if not exists redemptions_code_idx on billing.referral_redemptions (code);

-- Avisos de Stripe. Solo ids: el contenido se vuelve a pedir a Stripe.
create table if not exists billing.stripe_events (
  id           text        primary key,
  event_type   text        not null,
  object_id    text,
  status       text        not null default 'pending' check (status in ('pending', 'processing', 'done', 'dead')),
  attempts     integer     not null default 0,
  last_error   text,
  next_try_at  timestamptz not null default now(),
  received_at  timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists stripe_events_todo_idx on billing.stripe_events (next_try_at) where status in ('pending', 'processing');

alter table billing.entitlements add column if not exists max_ai_drafts_month integer not null default 0;


-- =============================================================================
-- RLS
-- =============================================================================

alter table billing.plan_prices          enable row level security;  -- sin policies
alter table billing.customers            enable row level security;  -- sin policies
alter table billing.referral_codes       enable row level security;
alter table billing.consents             enable row level security;
alter table billing.subscriptions        enable row level security;
alter table billing.subscription_ledger  enable row level security;
alter table billing.trials               enable row level security;  -- sin policies
alter table billing.trial_cards          enable row level security;  -- sin policies
alter table billing.referral_redemptions enable row level security;
alter table billing.stripe_events        enable row level security;  -- sin policies
revoke all on billing.plan_prices, billing.customers, billing.referral_codes, billing.consents,
  billing.subscriptions, billing.subscription_ledger, billing.trials, billing.trial_cards,
  billing.referral_redemptions, billing.stripe_events
from public, anon, authenticated, service_role;
grant select on billing.referral_codes, billing.consents, billing.subscriptions,
  billing.subscription_ledger, billing.referral_redemptions to authenticated;

do $$
declare
  v_table text;
begin
  foreach v_table in array array['consents', 'subscriptions', 'subscription_ledger'] loop
    execute format('drop policy if exists %I on billing.%I', v_table || '_select', v_table);
    execute format($p$create policy %I on billing.%I for select to authenticated using (
      tenant_id in (select c.tenant_id from billing.coaches c where c.coach_user_id = (select auth.uid()))
      or (select identity.is_admin()))$p$, v_table || '_select', v_table);
  end loop;
end;
$$;
drop policy if exists referral_codes_select on billing.referral_codes;
create policy referral_codes_select on billing.referral_codes
  for select to authenticated using ((select identity.is_admin()));
drop policy if exists referral_redemptions_select on billing.referral_redemptions;
create policy referral_redemptions_select on billing.referral_redemptions
  for select to authenticated using ((select identity.is_admin()));

-- Cuántos coaches trajo cada quien y cuánto pagaron la primera vez. Solo el admin ve filas.
create or replace view billing.referral_report with (security_invoker = on) as
select c.code, c.owner_name, c.max_uses, c.expires_at, c.is_active,
       count(r.tenant_id) filter (where r.paid_at is null)::integer as in_trial,
       count(r.paid_at)::integer                                   as paid_coaches,
       coalesce(sum(r.amount_cents), 0)::bigint                    as paid_cents
from billing.referral_codes c left join billing.referral_redemptions r using (code)
group by c.code;
revoke all on billing.referral_report from public, anon, authenticated, service_role;
grant select on billing.referral_report to authenticated;


-- =============================================================================
-- Plan vigente (reemplaza la versión de la migración 9)
-- =============================================================================

-- Entre un plan regalado y uno pagado gana el de más atletas.
create or replace function billing.refresh_entitlements(p_tenant_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_now billing.entitlements;
  v_new record;
begin
  select * into v_now from billing.entitlements where tenant_id = p_tenant_id for update;
  if not found then
    raise exception 'El coach todavía no existe en billing' using errcode = 'P0002';
  end if;

  select p.code, o.source, o.ends_at, p.max_athletes, p.max_workouts,
         case when o.source = 'trial' then 0 else p.max_ai_drafts_month end as max_ai  -- la prueba no incluye IA
  into v_new
  from (
    select c.plan_code, 'courtesy' as source, c.ends_at from billing.courtesies c
    where c.tenant_id = p_tenant_id and c.closed_at is null and c.ends_at > now()
    union all
    select s.plan_code, case when s.status = 'trialing' then 'trial' else 'subscription' end,
           case when s.status = 'trialing' then s.trial_ends_at
                when s.status = 'past_due' then s.grace_until
                when s.cancel_at_period_end then s.current_period_end end
    from billing.subscriptions s
    where s.tenant_id = p_tenant_id and s.rejected_reason is null and s.disputed_at is null
      and (s.status in ('trialing', 'active') or (s.status = 'past_due' and s.grace_until > now()))
    union all
    select 'none', 'none', null
  ) o join billing.plans p on p.code = o.plan_code
  order by p.max_athletes desc, (o.source = 'subscription') desc limit 1;

  if (v_now.plan_code, v_now.source, v_now.max_athletes, v_now.max_workouts, v_now.max_ai_drafts_month, v_now.ends_at)
     is not distinct from
     (v_new.code, v_new.source, v_new.max_athletes, v_new.max_workouts, v_new.max_ai, v_new.ends_at) then
    return;
  end if;
  update billing.entitlements set
    plan_code = v_new.code, source = v_new.source, max_athletes = v_new.max_athletes, max_workouts = v_new.max_workouts,
    max_ai_drafts_month = v_new.max_ai, ends_at = v_new.ends_at, version = version + 1, updated_at = now()
  where tenant_id = p_tenant_id returning * into v_now;

  insert into billing.outbox (event_type, tenant_id, payload)
  values ('CoachEntitlementsChanged', p_tenant_id, jsonb_build_object(
    'tenant_id', p_tenant_id, 'plan_code', v_new.code, 'max_athletes', v_new.max_athletes,
    'max_workouts', v_new.max_workouts, 'version', v_now.version));
end;
$$;


-- =============================================================================
-- Coach: cotizar, aceptar y cambiar
-- =============================================================================

-- Cuánto y cuándo se cobraría. Es lo que ve el coach antes de aceptar, y lo que se guarda.
create or replace function billing.quote_for(p_tenant uuid, p_plan_code text, p_interval text, p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_price billing.plan_prices;
  v_code  billing.referral_codes;
  v_trial boolean := not exists (select 1 from billing.trials where tenant_id = p_tenant);
  v_off   integer := 0;
begin
  select * into v_price from billing.plan_prices pp
  where pp.is_active and pp.plan_code = case when v_trial then 'starter' else p_plan_code end
    and pp.bill_interval = case when v_trial then 'month' else p_interval end;
  if not found then
    raise exception 'El plan no existe' using errcode = '22023';
  end if;
  if nullif(btrim(p_code), '') is not null then
    select * into v_code from billing.referral_codes c
    where c.code = upper(btrim(p_code)) and c.is_active and c.expires_at > now()
      and (select count(*) from billing.referral_redemptions r where r.code = c.code) < c.max_uses
      and not exists (select 1 from billing.subscription_ledger l where l.tenant_id = p_tenant and l.kind = 'paid');
    if found then
      v_off := coalesce(v_price.amount_cents * v_code.percent_off / 100, v_code.amount_off_cents);
    end if;
    -- Stripe no cobra menos de MX$10.
    if v_code.code is null or v_price.amount_cents - v_off < 1000 then
      return jsonb_build_object('error', 'invalid_code');
    end if;
  end if;
  return jsonb_build_object(
    'plan_code', v_price.plan_code, 'interval', v_price.bill_interval, 'trial_days', case when v_trial then 30 else 0 end,
    'amount_cents', v_price.amount_cents, 'discount_cents', v_off, 'referral_code', v_code.code,
    'first_charge_at', now() + case when v_trial then interval '30 days' else interval '0' end);
end;
$$;

create or replace function billing.get_quote(p_plan_code text default 'starter', p_interval text default 'month', p_code text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  -- Devuelve el error en vez de lanzarlo: así el intento sí cuenta y no se adivinan códigos.
  if not ops.check_rate_limit('billing_quote:' || auth.uid(), 40, 3600) then
    return jsonb_build_object('error', 'too_many_attempts');
  end if;
  return billing.quote_for(v_tenant, p_plan_code, p_interval, p_code);
end;
$$;

-- Guarda la aceptación y devuelve lo que la Edge Function necesita para abrir el pago.
create or replace function billing.prepare_checkout(
  p_plan_code text, p_interval text, p_code text, p_expected_cents integer, p_terms_version text, p_accepted boolean
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_quote  jsonb;
  v_id     uuid;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not ops.check_rate_limit('billing_checkout:' || auth.uid(), 20, 3600) then
    return jsonb_build_object('error', 'too_many_attempts');
  end if;
  if p_accepted is distinct from true or nullif(btrim(p_terms_version), '') is null then
    raise exception 'Falta aceptar el cobro' using errcode = '22023';
  end if;
  perform 1 from billing.entitlements where tenant_id = v_tenant for update;
  if not found then
    raise exception 'Tu perfil de coach se está preparando' using errcode = 'P0002';
  end if;
  if exists (select 1 from billing.subscriptions s where s.tenant_id = v_tenant and s.disputed_at is not null and s.dispute_cleared_at is null) then
    return jsonb_build_object('error', 'disputed');
  end if;
  if exists (select 1 from billing.subscriptions s where s.tenant_id = v_tenant and s.rejected_reason is null
             and s.disputed_at is null and s.status in ('trialing', 'active', 'past_due')) then
    return jsonb_build_object('error', 'already_subscribed');
  end if;
  v_quote := billing.quote_for(v_tenant, p_plan_code, p_interval, p_code);
  if v_quote ? 'error' then return v_quote; end if;
  -- Lo que vio en pantalla debe ser lo que se cobrará.
  if (v_quote ->> 'amount_cents')::integer - (v_quote ->> 'discount_cents')::integer is distinct from p_expected_cents then
    return jsonb_build_object('error', 'price_changed');
  end if;

  insert into billing.consents (tenant_id, user_id, kind, plan_code, bill_interval, amount_cents, discount_cents,
                                referral_code, first_charge_at, terms_version)
  values (v_tenant, auth.uid(), case when (v_quote ->> 'trial_days')::integer > 0 then 'trial' else 'purchase' end,
          v_quote ->> 'plan_code', v_quote ->> 'interval', (v_quote ->> 'amount_cents')::integer,
          (v_quote ->> 'discount_cents')::integer, v_quote ->> 'referral_code',
          (v_quote ->> 'first_charge_at')::timestamptz, btrim(p_terms_version))
  returning id into v_id;
  return v_quote || jsonb_build_object('consent_id', v_id);
end;
$$;

-- Cambiar de plan. Subir (o pasar a anual) es ahora; bajar, al terminar lo pagado.
create or replace function billing.prepare_change(
  p_plan_code text, p_interval text, p_terms_version text, p_accepted boolean
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_sub    billing.subscriptions;
  v_price  billing.plan_prices;
  v_now    boolean;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not ops.check_rate_limit('billing_change:' || auth.uid(), 20, 3600) then
    return jsonb_build_object('error', 'too_many_attempts');
  end if;
  if p_accepted is distinct from true or nullif(btrim(p_terms_version), '') is null then
    raise exception 'Falta aceptar el cobro' using errcode = '22023';
  end if;
  select * into v_sub from billing.subscriptions s where s.tenant_id = v_tenant and s.rejected_reason is null
    and s.disputed_at is null and s.status in ('trialing', 'active', 'past_due') for update;
  if not found then
    return jsonb_build_object('error', 'no_subscription');
  end if;
  if v_sub.status = 'past_due' then
    return jsonb_build_object('error', 'payment_due');
  end if;
  select * into v_price from billing.plan_prices pp where pp.is_active and pp.plan_code = p_plan_code and pp.bill_interval = p_interval;
  if not found then
    raise exception 'El plan no existe' using errcode = '22023';
  end if;
  if v_price.plan_code = v_sub.plan_code and v_price.bill_interval = v_sub.bill_interval then
    return jsonb_build_object('error', 'same_plan');
  end if;
  select v_sub.status = 'trialing' or n.position > o.position
         or (n.position = o.position and v_price.bill_interval = 'year')
  into v_now from billing.plans n, billing.plans o where n.code = v_price.plan_code and o.code = v_sub.plan_code;

  insert into billing.consents (tenant_id, user_id, kind, plan_code, bill_interval, amount_cents, first_charge_at, terms_version)
  values (v_tenant, auth.uid(), 'change', v_price.plan_code, v_price.bill_interval, v_price.amount_cents,
          case when v_now then now() else coalesce(v_sub.current_period_end, now()) end, btrim(p_terms_version));
  return jsonb_build_object('when', case when v_now then 'now' else 'period_end' end, 'ends_trial', v_sub.status = 'trialing',
    'plan_code', v_price.plan_code, 'interval', v_price.bill_interval, 'amount_cents', v_price.amount_cents,
    'stripe_subscription_id', v_sub.stripe_subscription_id);
end;
$$;


-- =============================================================================
-- Admin: códigos y contracargos
-- =============================================================================

create or replace function billing.create_referral_code(
  p_code text, p_owner_name text, p_percent_off integer, p_amount_off_cents integer, p_max_uses integer, p_expires_at timestamptz
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(btrim(p_code));
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_expires_at is null or p_expires_at <= now() or p_expires_at > now() + interval '2 years' then
    raise exception 'El vencimiento debe ser futuro y de máximo 2 años' using errcode = '22023';
  end if;
  if exists (select 1 from billing.referral_codes where code = v_code) then
    raise exception 'Ese código ya existe' using errcode = '23505';
  end if;
  insert into billing.referral_codes (code, owner_name, percent_off, amount_off_cents, max_uses, expires_at)
  values (v_code, btrim(p_owner_name), p_percent_off, p_amount_off_cents, p_max_uses, p_expires_at);
  return v_code;
exception when check_violation or not_null_violation then
  raise exception 'Datos del código inválidos' using errcode = '22023';
end;
$$;

-- Apagar un código no afecta a quien ya lo aceptó.
create or replace function billing.set_referral_code_active(p_code text, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  update billing.referral_codes set is_active = coalesce(p_active, false) where code = upper(btrim(p_code));
  if not found then
    raise exception 'El código no existe' using errcode = 'P0002';
  end if;
end;
$$;

-- Tras un contracargo el coach no puede volver a contratar hasta que el admin lo permita.
create or replace function billing.clear_dispute(p_tenant_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  update billing.subscriptions set dispute_cleared_at = now()
  where tenant_id = p_tenant_id and disputed_at is not null and dispute_cleared_at is null;
end;
$$;


-- =============================================================================
-- Sistema: solo service_role (Edge Functions)
-- =============================================================================

create or replace function billing.get_checkout_context(p_consent_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tenant_id', c.tenant_id, 'stripe_customer_id', cu.stripe_customer_id,
    'stripe_price_id', pp.stripe_price_id, 'trial_days', case when c.kind = 'trial' then 30 else 0 end,
    'code', rc.code, 'percent_off', rc.percent_off, 'amount_off_cents', rc.amount_off_cents)
  from billing.consents c
  join billing.plan_prices pp on pp.plan_code = c.plan_code and pp.bill_interval = c.bill_interval and pp.is_active
  left join billing.customers cu on cu.tenant_id = c.tenant_id
  left join billing.referral_codes rc on rc.code = c.referral_code
  where c.id = p_consent_id and c.kind <> 'change' and c.accepted_at > now() - interval '1 hour';
$$;

-- Devuelve el cliente que queda guardado (el primero, si dos llamadas llegan juntas).
create or replace function billing.attach_customer(p_tenant_id uuid, p_stripe_customer_id text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  insert into billing.customers (tenant_id, stripe_customer_id) values (p_tenant_id, p_stripe_customer_id)
  on conflict (tenant_id) do nothing;
  return (select stripe_customer_id from billing.customers where tenant_id = p_tenant_id);
end;
$$;

create or replace function billing.receive_stripe_event(p_id text, p_type text, p_object_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into billing.stripe_events (id, event_type, object_id) values (p_id, p_type, p_object_id)
  on conflict (id) do nothing;
  return found;
end;
$$;

-- Toma avisos por procesar. Si un worker murió a medias, a los 5 minutos se vuelve a tomar.
create or replace function billing.claim_stripe_events(p_limit integer default 10)
returns setof billing.stripe_events language sql security definer set search_path = '' as $$
  update billing.stripe_events e set status = 'processing', attempts = e.attempts + 1, next_try_at = now() + interval '5 minutes'
  where e.id in (select x.id from billing.stripe_events x where x.status in ('pending', 'processing') and x.next_try_at <= now()
                 order by x.received_at limit least(p_limit, 50) for update skip locked)
  returning e.*;
$$;

create or replace function billing.finish_stripe_event(p_id text, p_error text default null)
returns void language sql security definer set search_path = '' as $$
  update billing.stripe_events set
    status = case when p_error is null then 'done' when attempts >= 8 then 'dead' else 'pending' end,
    next_try_at = now() + attempts * attempts * interval '1 minute',
    last_error = left(p_error, 500), processed_at = case when p_error is null then now() end
  where id = p_id and status = 'processing';
$$;

-- Guarda cómo está la suscripción en Stripe. p_data: subscription_id, customer_id, consent_id,
-- status, price_id, next_price_id, trial_end, current_period_end, cancel_at_period_end,
-- card_fingerprint, has_discount, fetched_at (tomado ANTES de preguntarle a Stripe).
-- Devuelve qué debe hacer la Edge Function: none | cancel | apply_discount.
create or replace function billing.sync_subscription(p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id      text := p_data ->> 'subscription_id';
  v_status  text := p_data ->> 'status';
  v_fetched timestamptz := (p_data ->> 'fetched_at')::timestamptz;
  v_tenant  uuid;
  v_price   billing.plan_prices;
  v_next    billing.plan_prices;
  v_sub     billing.subscriptions;
  v_new     boolean;
  v_reject  text;
  v_code    billing.referral_codes;
begin
  select tenant_id into v_tenant from billing.customers where stripe_customer_id = p_data ->> 'customer_id';
  if not found then
    raise exception 'Cliente de Stripe desconocido' using errcode = 'P0002';
  end if;
  perform 1 from billing.entitlements where tenant_id = v_tenant for update;  -- uno a la vez por coach
  select * into v_price from billing.plan_prices where stripe_price_id = p_data ->> 'price_id';
  if not found then
    raise exception 'Precio de Stripe desconocido' using errcode = 'P0002';
  end if;
  select * into v_next from billing.plan_prices where stripe_price_id = p_data ->> 'next_price_id';
  select * into v_sub from billing.subscriptions where stripe_subscription_id = v_id;
  v_new := not found;

  if not v_new and v_sub.synced_at > v_fetched then
    return jsonb_build_object('action', 'none');  -- otro worker ya guardó algo más nuevo
  end if;

  if v_new then
    if v_status in ('trialing', 'active', 'past_due') and exists (
        select 1 from billing.subscriptions s where s.tenant_id = v_tenant and s.rejected_reason is null
        and s.disputed_at is null and s.status in ('trialing', 'active', 'past_due')) then
      v_reject := 'already_subscribed';
    elsif v_status = 'trialing' then
      insert into billing.trials (tenant_id) values (v_tenant) on conflict do nothing;
      if not found then
        v_reject := 'card_already_used';
      elsif p_data ->> 'card_fingerprint' is not null then
        insert into billing.trial_cards (fingerprint, tenant_id) values (p_data ->> 'card_fingerprint', v_tenant)
        on conflict do nothing;
        if not found then v_reject := 'card_already_used'; end if;
      end if;
    end if;
  end if;

  insert into billing.subscriptions as s (stripe_subscription_id, tenant_id, consent_id, plan_code, bill_interval, status,
    trial_ends_at, current_period_end, cancel_at_period_end, next_plan_code, next_bill_interval, rejected_reason, synced_at)
  values (v_id, v_tenant, (select id from billing.consents where id = (p_data ->> 'consent_id')::uuid and tenant_id = v_tenant),
    v_price.plan_code, v_price.bill_interval, v_status, (p_data ->> 'trial_end')::timestamptz,
    (p_data ->> 'current_period_end')::timestamptz, coalesce((p_data ->> 'cancel_at_period_end')::boolean, false),
    v_next.plan_code, v_next.bill_interval, v_reject, v_fetched)
  on conflict (stripe_subscription_id) do update set
    plan_code = excluded.plan_code, bill_interval = excluded.bill_interval, status = excluded.status,
    trial_ends_at = excluded.trial_ends_at, current_period_end = excluded.current_period_end,
    cancel_at_period_end = excluded.cancel_at_period_end, next_plan_code = excluded.next_plan_code,
    next_bill_interval = excluded.next_bill_interval, synced_at = excluded.synced_at,
    -- 7 días de gracia desde el primer rechazo, solo para quien ya pagó alguna vez.
    grace_until = case when excluded.status <> 'past_due' then null
      else coalesce(s.grace_until, case when exists (select 1 from billing.subscription_ledger l
        where l.tenant_id = s.tenant_id and l.kind = 'paid') then now() + interval '7 days' end) end
  returning * into v_sub;

  if v_new and v_reject is null then
    insert into billing.referral_redemptions (tenant_id, code)
    select v_tenant, c.referral_code from billing.consents c
    where c.id = v_sub.consent_id and c.referral_code is not null and v_status in ('trialing', 'active')
    on conflict (tenant_id) do nothing;
  elsif v_status in ('canceled', 'incomplete_expired', 'unpaid') and v_sub.rejected_reason is null then
    -- Se fue sin pagar: el código queda libre para otra persona.
    delete from billing.referral_redemptions where tenant_id = v_tenant and paid_at is null
      and not exists (select 1 from billing.subscriptions x where x.tenant_id = v_tenant and x.rejected_reason is null
                      and x.disputed_at is null and x.status in ('trialing', 'active', 'past_due'));
  end if;
  perform billing.refresh_entitlements(v_tenant);

  if v_status in ('trialing', 'active', 'past_due')
     and (v_sub.rejected_reason is not null or v_sub.disputed_at is not null or v_sub.cancel_requested_at is not null) then
    return jsonb_build_object('action', 'cancel');
  end if;
  -- El descuento se pone ya empezada la prueba: antes se gastaría en la factura de $0.
  if v_status = 'trialing' and not coalesce((p_data ->> 'has_discount')::boolean, false) then
    select c.* into v_code from billing.referral_redemptions r join billing.referral_codes c using (code)
    where r.tenant_id = v_tenant and r.paid_at is null;
    if found then
      return jsonb_build_object('action', 'apply_discount', 'code', v_code.code,
        'percent_off', v_code.percent_off, 'amount_off_cents', v_code.amount_off_cents);
    end if;
  end if;
  return jsonb_build_object('action', 'none');
end;
$$;

-- Anota un pago, un rechazo, una devolución o un contracargo. Repetirlo no lo duplica.
create or replace function billing.record_movement(
  p_subscription_id text, p_kind text, p_external_key text, p_invoice_id text, p_amount_cents integer, p_occurred_at timestamptz
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid;
begin
  select tenant_id into v_tenant from billing.subscriptions where stripe_subscription_id = p_subscription_id;
  if not found then
    raise exception 'Suscripción desconocida' using errcode = 'P0002';
  end if;
  if p_kind = 'paid' and p_amount_cents = 0 then
    return jsonb_build_object('action', 'none');  -- factura de $0 de la prueba: no es un pago
  end if;
  perform 1 from billing.entitlements where tenant_id = v_tenant for update;
  insert into billing.subscription_ledger (tenant_id, stripe_subscription_id, kind, external_key, stripe_invoice_id, amount_cents, occurred_at)
  values (v_tenant, p_subscription_id, p_kind, p_external_key, p_invoice_id, p_amount_cents, p_occurred_at)
  on conflict (external_key) do nothing;
  if not found then
    return jsonb_build_object('action', case when p_kind = 'disputed' then 'cancel' else 'none' end);
  end if;

  if p_kind = 'paid' then
    update billing.referral_redemptions set paid_at = p_occurred_at, amount_cents = p_amount_cents
    where tenant_id = v_tenant and paid_at is null;  -- solo el primer pago cuenta
  elsif p_kind = 'disputed' then
    update billing.subscriptions set disputed_at = p_occurred_at
    where stripe_subscription_id = p_subscription_id and disputed_at is null;
    perform billing.refresh_entitlements(v_tenant);
    return jsonb_build_object('action', 'cancel');
  end if;
  return jsonb_build_object('action', 'none');
end;
$$;

-- El banco resolvió a favor de Afondo: puede volver a contratar.
create or replace function billing.dispute_won(p_subscription_id text)
returns void language sql security definer set search_path = '' as $$
  update billing.subscriptions set dispute_cleared_at = now()
  where stripe_subscription_id = p_subscription_id and disputed_at is not null and dispute_cleared_at is null;
$$;

-- Suscripciones que hay que volver a preguntar: por si se perdió un aviso, o hay que cancelarla.
create or replace function billing.subscriptions_to_check(p_limit integer default 20)
returns setof text language sql stable security definer set search_path = '' as $$
  select s.stripe_subscription_id from billing.subscriptions s
  where s.status in ('trialing', 'active', 'past_due') and s.synced_at < now() - interval '1 hour'
    and (s.current_period_end < now() - interval '2 hours' or s.cancel_requested_at is not null
         or s.rejected_reason is not null or s.disputed_at is not null)
  order by s.synced_at limit least(p_limit, 50);
$$;

-- Cuenta desactivada: se deja de cobrar.
create or replace function billing.on_user_deactivated(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into billing.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;
  update billing.subscriptions s set cancel_requested_at = now(), synced_at = s.synced_at - interval '2 hours'
  from billing.coaches c
  where c.coach_user_id = (p_payload ->> 'user_id')::uuid and s.tenant_id = c.tenant_id
    and s.status in ('trialing', 'active', 'past_due') and s.cancel_requested_at is null;
end;
$$;

-- Cada hora: termina la gracia y limpia avisos viejos.
create or replace function billing.expire_grace()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid;
begin
  for v_tenant in select tenant_id from billing.subscriptions where status = 'past_due' and grace_until <= now() order by tenant_id
  loop
    perform billing.refresh_entitlements(v_tenant);
  end loop;
  delete from billing.stripe_events where status = 'done' and processed_at < now() - interval '90 days';
end;
$$;

-- Despierta al worker solo si hay algo que hacer. La dirección y el secreto viven en Vault.
create or replace function billing.wake_worker()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url    text;
  v_secret text;
begin
  if not exists (select 1 from billing.stripe_events where status in ('pending', 'processing') and next_try_at <= now())
     and not exists (select 1 from billing.subscriptions_to_check(1)) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'billing_worker_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'billing_worker_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-worker-secret', v_secret), timeout_milliseconds := 20000);
end;
$$;

create or replace function billing.block_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Los movimientos no se editan ni se borran' using errcode = '42501';
end;
$$;
create or replace trigger ledger_immutable before update or delete on billing.subscription_ledger
  for each row execute function billing.block_change();


-- =============================================================================
-- Grants, auditoría y tareas
-- =============================================================================

revoke all on all functions in schema billing from public, anon, authenticated, service_role;
grant execute on function
  billing.grant_courtesy(uuid, text, timestamptz, text), billing.end_courtesy(uuid),
  billing.get_quote(text, text, text),
  billing.prepare_checkout(text, text, text, integer, text, boolean),
  billing.prepare_change(text, text, text, boolean),
  billing.create_referral_code(text, text, integer, integer, integer, timestamptz),
  billing.set_referral_code_active(text, boolean),
  billing.clear_dispute(uuid)
to authenticated;
grant execute on function
  billing.get_checkout_context(uuid), billing.attach_customer(uuid, text),
  billing.receive_stripe_event(text, text, text), billing.claim_stripe_events(integer),
  billing.finish_stripe_event(text, text), billing.sync_subscription(jsonb),
  billing.record_movement(text, text, text, text, integer, timestamptz),
  billing.dispute_won(text), billing.subscriptions_to_check(integer)
to service_role;

create or replace trigger audit_subscriptions
  after insert or update on billing.subscriptions
  for each row execute function audit.record_change('stripe_subscription_id', 'tenant_id', 'plan_code', 'bill_interval',
    'status', 'cancel_at_period_end', 'rejected_reason', 'disputed_at', 'dispute_cleared_at');
create or replace trigger audit_referral_codes
  after insert or update on billing.referral_codes
  for each row execute function audit.record_change('code', 'owner_name', 'percent_off', 'amount_off_cents', 'max_uses', 'expires_at', 'is_active');

insert into ops.event_handlers (event_type, consumer, handler_function)
values ('UserDeactivated', 'billing', 'on_user_deactivated')
on conflict (event_type, consumer) do update set handler_function = excluded.handler_function;

select cron.schedule('expire-billing-grace', '12 * * * *', 'select billing.expire_grace()');
select cron.schedule('wake-billing-worker', '* * * * *', 'select billing.wake_worker()');
