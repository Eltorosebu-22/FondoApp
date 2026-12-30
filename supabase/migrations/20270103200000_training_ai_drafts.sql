-- =============================================================================
-- Migración 17: training, rutinas con IA (ADR-042 y ADR-066)
--
-- Idempotente. El coach escribe un texto y la Edge Function `ai-workout-draft` lo
-- convierte en un borrador. Aquí solo se cuenta el uso y se guarda el borrador 24 h:
--   1. reserve_ai_draft(): con la sesión del coach, aparta el uso ANTES de llamar a la IA.
--   2. finish_ai_draft(): con el rol `ai_drafts_api`, entrega el borrador o libera el uso.
-- El texto del coach nunca llega a la base.
--
-- Después de aplicar, el dueño del proyecto hace dos cosas que no van en un archivo:
--   - poner contraseña al rol: alter role ai_drafts_api password '...';
--   - encender la función: nace apagada.
-- =============================================================================


-- =============================================================================
-- Límite del plan: billing avisa y training guarda su copia
-- =============================================================================

-- Igual que en la migración 10; el aviso ahora lleva también las rutinas con IA.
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
    'max_workouts', v_new.max_workouts, 'max_ai_drafts_month', v_new.max_ai, 'version', v_now.version));
end;
$$;
revoke all on function billing.refresh_entitlements(uuid) from public, anon, authenticated, service_role;

alter table training.entitlements
  add column if not exists max_ai_drafts_month integer not null default 0 check (max_ai_drafts_month >= 0);

-- Una sola vez, para los coaches que ya existen. Desde aquí se actualiza por evento.
update training.entitlements t set max_ai_drafts_month = b.max_ai_drafts_month
from billing.entitlements b
where b.tenant_id = t.tenant_id and t.max_ai_drafts_month <> b.max_ai_drafts_month;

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
    -- Un aviso anterior a esta migración no trae el dato: se conserva el que hay.
    max_ai_drafts_month = coalesce((p_payload ->> 'max_ai_drafts_month')::integer, max_ai_drafts_month),
    version = (p_payload ->> 'version')::integer, updated_at = now()
  where tenant_id = p_tenant_id and version < (p_payload ->> 'version')::integer;
end;
$$;


-- =============================================================================
-- Tablas. Sin lectura directa: todo por RPC.
-- =============================================================================

create table if not exists training.ai_settings (
  id                      boolean     primary key default true check (id),  -- una sola fila
  enabled                 boolean     not null default false,
  model                   text        not null check (model ~ '^claude-[a-z0-9-]{3,60}$'),
  -- Precio del modelo, en millonésimas de dólar por millón de tokens. Se cambia junto con el modelo.
  input_usd_micros_mtok   bigint      not null check (input_usd_micros_mtok >= 0),
  output_usd_micros_mtok  bigint      not null check (output_usd_micros_mtok >= 0),
  monthly_cap_usd_micros  bigint      not null check (monthly_cap_usd_micros >= 0),
  max_input_chars         integer     not null check (max_input_chars between 100 and 20000),
  max_output_tokens       integer     not null check (max_output_tokens between 1000 and 64000),
  max_failed_day          integer     not null check (max_failed_day between 1 and 100),
  updated_at              timestamptz not null default now()
);
-- Haiku 5.5: US$0.10 de entrada y US$0.50 de salida por millón. Tope de US$25 al mes para toda la plataforma.
insert into training.ai_settings
  (model, input_usd_micros_mtok, output_usd_micros_mtok, monthly_cap_usd_micros, max_input_chars, max_output_tokens, max_failed_day)
values ('claude-haiku-5-5', 100000, 500000, 25000000, 5000, 16000, 10)
on conflict (id) do nothing;

create table if not exists training.ai_draft_requests (
  id              uuid        primary key,  -- lo genera la app: repetirlo no gasta otro uso
  tenant_id       uuid        not null references training.coaches (tenant_id) on delete cascade,
  coach_user_id   uuid        not null,
  month           date        not null,     -- primer día del mes en la zona del coach
  status          text        not null default 'pending' check (status in ('pending', 'delivered', 'failed')),
  expires_at      timestamptz not null default now() + interval '3 minutes',
  error_code      text        check (error_code ~ '^[a-z_]{1,40}$'),
  model           text        not null,
  input_tokens    integer     check (input_tokens >= 0),
  output_tokens   integer     check (output_tokens >= 0),
  -- Al apartar se anota el costo máximo de la respuesta; al cerrar, el real. Si la función
  -- muere a medio camino queda el máximo, y el tope mensual nunca se queda corto por eso.
  cost_usd_micros bigint      not null check (cost_usd_micros >= 0),
  draft           jsonb       check (jsonb_typeof(draft) = 'object' and octet_length(draft::text) <= 200000),
  created_at      timestamptz not null default now(),
  finished_at     timestamptz,
  check ((status = 'pending') = (finished_at is null)),
  check (draft is null or status = 'delivered')
);
comment on table training.ai_draft_requests is 'No guarda el texto del coach. El borrador se borra a las 24 h.';
create index if not exists ai_draft_requests_month_idx
  on training.ai_draft_requests (tenant_id, month) where status in ('pending', 'delivered');
create index if not exists ai_draft_requests_day_idx on training.ai_draft_requests (tenant_id, created_at);
create index if not exists ai_draft_requests_cost_idx on training.ai_draft_requests (created_at) include (cost_usd_micros);
create index if not exists ai_draft_requests_purge_idx on training.ai_draft_requests (finished_at) where draft is not null;

alter table training.ai_settings enable row level security;
alter table training.ai_draft_requests enable row level security;
revoke all on training.ai_settings, training.ai_draft_requests from public, anon, authenticated, service_role;


-- =============================================================================
-- Rol de la Edge Function: solo puede cerrar un uso. Nace sin contraseña, así que nadie entra con él.
-- =============================================================================

do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'ai_drafts_api') then
    create role ai_drafts_api login noinherit connection limit 20;
  end if;
end;
$$;
alter role ai_drafts_api set statement_timeout = '5s';


-- =============================================================================
-- Piezas internas. Sin grants.
-- =============================================================================

-- Usos gastados o apartados este mes. Un apartado vencido no cuenta.
create or replace function training.ai_uses(p_tenant uuid, p_month date)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from training.ai_draft_requests
  where tenant_id = p_tenant and month = p_month
    and (status = 'delivered' or (status = 'pending' and expires_at > now()));
$$;

create or replace function training.ai_spent()
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(cost_usd_micros), 0)::bigint from training.ai_draft_requests
  where created_at >= date_trunc('month', now(), 'UTC');
$$;


-- =============================================================================
-- RPC del coach
-- =============================================================================

-- Aparta un uso. `status` = 'reserved' es el único caso en que se llama a la IA.
-- Con un id ya usado devuelve lo que pasó con él, sin apartar otro.
create or replace function training.reserve_ai_draft(p_request_id uuid, p_chars integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := training.creation_scope(false);  -- activo, coach, con plan; bloquea al coach
  v_zone   text := coaching.tenant_timezone(v_tenant);
  v_month  date := date_trunc('month', now() at time zone v_zone)::date;
  v_set    training.ai_settings;
  v_row    training.ai_draft_requests;
  v_max    integer;
  v_failed integer;
begin
  if p_request_id is null then
    raise exception 'Falta el id' using errcode = '22023';
  end if;
  select * into v_row from training.ai_draft_requests where id = p_request_id;
  if found then
    if v_row.tenant_id <> v_tenant then
      raise exception 'Id inválido' using errcode = '22023';
    end if;
    if v_row.status = 'pending' and v_row.expires_at <= now() then
      return jsonb_build_object('status', 'failed', 'error_code', 'expired');
    end if;
    return jsonb_build_object('status', v_row.status, 'error_code', v_row.error_code, 'draft', v_row.draft);
  end if;

  select * into v_set from training.ai_settings;
  if p_chars is null or p_chars not between 1 and v_set.max_input_chars then
    raise exception 'El texto puede tener hasta % letras', v_set.max_input_chars using errcode = '22023';
  end if;
  perform training.check_workout_limit(v_tenant);

  select max_ai_drafts_month into v_max from training.entitlements where tenant_id = v_tenant;
  if v_max = 0 then
    raise exception 'Tu plan no incluye rutinas con IA' using errcode = '54000';
  end if;
  if training.ai_uses(v_tenant, v_month) >= v_max then
    raise exception 'Ya usaste tus % rutinas con IA de este mes', v_max using errcode = '54000';
  end if;

  -- Fallidos de hoy, más los que siguen en curso porque también podrían fallar.
  select count(*) into v_failed from training.ai_draft_requests
  where tenant_id = v_tenant and status <> 'delivered'
    and created_at >= date_trunc('day', now() at time zone v_zone) at time zone v_zone;
  if v_failed >= v_set.max_failed_day then
    raise exception 'Hoy hubo demasiados intentos sin resultado. Intenta mañana o arma la rutina a mano' using errcode = '54000';
  end if;

  -- Uno a la vez en toda la plataforma: sin esto, dos coaches a la vez podrían pasar el tope.
  perform pg_advisory_xact_lock(hashtext('training.ai_spent'));
  if not v_set.enabled or training.ai_spent() >= v_set.monthly_cap_usd_micros then
    raise exception 'Las rutinas con IA no están disponibles por ahora. Puedes armarla a mano' using errcode = '54000';
  end if;

  insert into training.ai_draft_requests (id, tenant_id, coach_user_id, month, model, cost_usd_micros)
  values (p_request_id, v_tenant, auth.uid(), v_month, v_set.model,
    ceil(v_set.max_output_tokens::numeric * v_set.output_usd_micros_mtok / 1000000));
  return jsonb_build_object('status', 'reserved', 'model', v_set.model, 'max_output_tokens', v_set.max_output_tokens);
end;
$$;

-- Lo que ve el coach: cuántos usos lleva y cuándo se renuevan. Sin costos ni modelo.
create or replace function training.get_ai_usage()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
  v_month  date;
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  v_month := date_trunc('month', now() at time zone coaching.tenant_timezone(v_tenant))::date;
  return (select jsonb_build_object(
      'used', training.ai_uses(v_tenant, v_month), 'max', e.max_ai_drafts_month,
      'renews_on', (v_month + interval '1 month')::date, 'max_input_chars', s.max_input_chars,
      'is_available', s.enabled and training.ai_spent() < s.monthly_cap_usd_micros)
    from training.entitlements e cross join training.ai_settings s where e.tenant_id = v_tenant);
end;
$$;


-- =============================================================================
-- RPC del rol ai_drafts_api
-- =============================================================================

-- Cierra un uso apartado. Devuelve false si ya estaba cerrado o venció: entonces no se entrega nada.
create or replace function training.finish_ai_draft(
  p_request_id    uuid,
  p_status        text,
  p_input_tokens  integer,
  p_output_tokens integer,
  p_draft         jsonb default null,
  p_error_code    text  default null
)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_status is null or p_status not in ('delivered', 'failed') or (p_status = 'delivered') <> (p_draft is not null) then
    raise exception 'Datos inválidos' using errcode = '22023';
  end if;
  update training.ai_draft_requests r set
    status = p_status, draft = p_draft, error_code = p_error_code, finished_at = now(),
    input_tokens = p_input_tokens, output_tokens = p_output_tokens,
    -- Sin tokens no se sabe cuánto costó (se cortó la espera): se queda el máximo.
    cost_usd_micros = coalesce(ceil((p_input_tokens::numeric * s.input_usd_micros_mtok
      + p_output_tokens::numeric * s.output_usd_micros_mtok) / 1000000), r.cost_usd_micros)
  from training.ai_settings s
  where r.id = p_request_id and r.status = 'pending' and r.expires_at > now();
  return found;
end;
$$;


-- =============================================================================
-- RPC del admin: ajustes y costo. Nunca el borrador.
-- =============================================================================

create or replace function training.get_ai_report()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'settings', (select to_jsonb(s) - 'id' from training.ai_settings s),
    'spent_usd_micros', training.ai_spent(),
    'coaches', (select coalesce(jsonb_agg(c order by c.cost_usd_micros desc), '[]'::jsonb) from (
      select tenant_id, count(*) filter (where status = 'delivered') as delivered,
        count(*) filter (where status <> 'delivered') as not_delivered, sum(cost_usd_micros)::bigint as cost_usd_micros
      from training.ai_draft_requests where created_at >= date_trunc('month', now(), 'UTC')
      group by tenant_id order by sum(cost_usd_micros) desc limit 200) c));
end;
$$;

-- null = no cambiar. Cambiar de modelo exige sus dos precios: sin ellos el tope contaría mal.
create or replace function training.set_ai_settings(
  p_enabled                boolean default null,
  p_model                  text    default null,
  p_input_usd_micros_mtok  bigint  default null,
  p_output_usd_micros_mtok bigint  default null,
  p_monthly_cap_usd_micros bigint  default null,
  p_max_input_chars        integer default null,
  p_max_output_tokens      integer default null,
  p_max_failed_day         integer default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not identity.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_model is not null and (p_input_usd_micros_mtok is null or p_output_usd_micros_mtok is null) then
    raise exception 'Para cambiar de modelo faltan sus precios' using errcode = '22023';
  end if;
  update training.ai_settings set
    enabled = coalesce(p_enabled, enabled), model = coalesce(p_model, model),
    input_usd_micros_mtok = coalesce(p_input_usd_micros_mtok, input_usd_micros_mtok),
    output_usd_micros_mtok = coalesce(p_output_usd_micros_mtok, output_usd_micros_mtok),
    monthly_cap_usd_micros = coalesce(p_monthly_cap_usd_micros, monthly_cap_usd_micros),
    max_input_chars = coalesce(p_max_input_chars, max_input_chars),
    max_output_tokens = coalesce(p_max_output_tokens, max_output_tokens),
    max_failed_day = coalesce(p_max_failed_day, max_failed_day), updated_at = now();
exception when check_violation then
  raise exception 'Valor fuera de lo permitido' using errcode = '22023';
end;
$$;

create or replace trigger audit_ai_settings
  after update on training.ai_settings
  for each row execute function audit.record_change('id', 'enabled', 'model', 'input_usd_micros_mtok',
    'output_usd_micros_mtok', 'monthly_cap_usd_micros', 'max_input_chars', 'max_output_tokens', 'max_failed_day');


-- =============================================================================
-- Limpieza: el borrador a las 24 h; el registro de uso y costo, a los 2 años
-- =============================================================================

create or replace function training.purge_ai_drafts()
returns void language sql security definer set search_path = '' as $$
  update training.ai_draft_requests set draft = null
  where draft is not null and finished_at < now() - interval '24 hours';
  delete from training.ai_draft_requests where created_at < now() - interval '2 years';
$$;
select cron.schedule('purge-ai-drafts', '*/15 * * * *', 'select training.purge_ai_drafts()');


-- =============================================================================
-- Grants
-- =============================================================================

revoke all on function
  training.on_entitlements_changed(uuid, text, uuid, jsonb), training.ai_uses(uuid, date), training.ai_spent(),
  training.reserve_ai_draft(uuid, integer), training.get_ai_usage(),
  training.finish_ai_draft(uuid, text, integer, integer, jsonb, text), training.get_ai_report(),
  training.set_ai_settings(boolean, text, bigint, bigint, bigint, integer, integer, integer), training.purge_ai_drafts()
from public, anon, authenticated, service_role;
grant execute on function
  training.reserve_ai_draft(uuid, integer), training.get_ai_usage(), training.get_ai_report(),
  training.set_ai_settings(boolean, text, bigint, bigint, bigint, integer, integer, integer)
to authenticated;

grant usage on schema training to ai_drafts_api;
grant execute on function training.finish_ai_draft(uuid, text, integer, integer, jsonb, text) to ai_drafts_api;
