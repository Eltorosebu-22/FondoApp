-- Pro, Elite y los planes anuales se pueden pagar desde hoy, sin prueba (ADR-058).
-- Antes, a quien no había usado su prueba siempre se le cotizaba Starter mensual.
-- Solo cambia esta función interna: mismos permisos, sin tablas nuevas.

create or replace function billing.quote_for(p_tenant uuid, p_plan_code text, p_interval text, p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_price billing.plan_prices;
  v_code  billing.referral_codes;
  -- Solo Starter mensual tiene prueba, y solo quien nunca ha tenido una suscripción.
  v_trial boolean := coalesce(p_plan_code = 'starter' and p_interval = 'month', false)
    and not exists (select 1 from billing.trials where tenant_id = p_tenant)
    and not exists (select 1 from billing.subscriptions where tenant_id = p_tenant);
  v_off   integer := 0;
begin
  select * into v_price from billing.plan_prices pp
  where pp.is_active and pp.plan_code = p_plan_code and pp.bill_interval = p_interval;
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

-- Interna: la llaman get_quote y prepare_checkout, nadie más.
revoke all on function billing.quote_for(uuid, text, text, text) from public, anon, authenticated, service_role;
