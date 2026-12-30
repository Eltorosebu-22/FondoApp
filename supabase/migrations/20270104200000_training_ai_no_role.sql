-- =============================================================================
-- Migración 18: rutinas con IA sin llave extra (ADR-067)
--
-- Idempotente. Se quita el rol `ai_drafts_api`: el uso se cierra con la sesión del coach.
-- Nadie puede decir "falló", así que nadie obtiene rutinas gratis:
--   - si la IA entrega, la función marca el uso ANTES de mostrar el borrador;
--   - si falla, lo apartado vence solo a los 2 minutos y el uso regresa.
-- =============================================================================

drop function if exists training.finish_ai_draft(uuid, text, integer, integer, jsonb, text);
do $$
begin
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'ai_drafts_api') then
    revoke usage on schema training from ai_drafts_api;
    drop role ai_drafts_api;
  end if;
end;
$$;

-- Solo quedan dos estados. Un `pending` vencido es un intento sin resultado.
alter table training.ai_draft_requests drop column if exists error_code;
alter table training.ai_draft_requests drop constraint if exists ai_draft_requests_status_check;
alter table training.ai_draft_requests
  add constraint ai_draft_requests_status_check check (status in ('pending', 'delivered'));
alter table training.ai_draft_requests alter column expires_at set default now() + interval '2 minutes';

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
      return jsonb_build_object('status', 'expired');
    end if;
    return jsonb_build_object('status', v_row.status, 'draft', v_row.draft);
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

  -- Sin resultado hoy, más los que siguen en curso porque también podrían fallar.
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

-- Gasta el uso apartado y guarda el borrador 24 h. false = venció o ya se entregó: no se muestra nada.
-- Lo llama la Edge Function con la sesión del coach. Si el coach la llama por su cuenta, solo gasta
-- su propio uso. El costo nunca pasa de lo apartado: así un coach no puede inflarlo y llenar el tope
-- de todos. El freno del gasto real es el límite de la cuenta de la IA.
create or replace function training.deliver_ai_draft(
  p_request_id uuid, p_input_tokens integer, p_output_tokens integer, p_draft jsonb
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_input_tokens is null or p_output_tokens is null then
    raise exception 'Borrador inválido' using errcode = '22023';
  end if;
  update training.ai_draft_requests r set
    status = 'delivered', draft = coalesce(p_draft, 'null'::jsonb), finished_at = now(),
    input_tokens = p_input_tokens, output_tokens = p_output_tokens,
    cost_usd_micros = least(r.cost_usd_micros, ceil((p_input_tokens::numeric * s.input_usd_micros_mtok
      + p_output_tokens::numeric * s.output_usd_micros_mtok) / 1000000))
  from training.ai_settings s
  where r.id = p_request_id and r.tenant_id = v_tenant and r.status = 'pending' and r.expires_at > now();
  return found;
exception when check_violation or not_null_violation then
  raise exception 'Borrador inválido' using errcode = '22023';
end;
$$;

revoke all on function training.reserve_ai_draft(uuid, integer), training.deliver_ai_draft(uuid, integer, integer, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function training.reserve_ai_draft(uuid, integer), training.deliver_ai_draft(uuid, integer, integer, jsonb)
  to authenticated;
