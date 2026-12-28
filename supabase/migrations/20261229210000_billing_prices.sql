-- =============================================================================
-- Migración 11: publicar en Stripe los precios de billing.plans
--
-- Idempotente. Solo service_role. El precio se decide en billing.plans; la Edge Function
-- crea el precio en Stripe y guarda aquí su id. Si el monto cambia, el precio anterior
-- queda inactivo y quien ya lo paga lo conserva.
-- =============================================================================

create or replace function billing.prices_to_publish()
returns table (plan_code text, plan_name text, bill_interval text, amount_cents integer)
language sql stable security definer set search_path = '' as $$
  select p.code, p.name, x.i, x.c
  from billing.plans p cross join lateral (values ('month', p.price_month_cents), ('year', p.price_year_cents)) x (i, c)
  where p.is_active and x.c > 0 and not exists (
    select 1 from billing.plan_prices pp
    where pp.plan_code = p.code and pp.bill_interval = x.i and pp.amount_cents = x.c and pp.is_active)
  order by p.position, x.i;
$$;

create or replace function billing.save_plan_price(
  p_stripe_price_id text, p_plan_code text, p_interval text, p_amount_cents integer
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update billing.plan_prices set is_active = false
  where plan_code = p_plan_code and bill_interval = p_interval and is_active and stripe_price_id <> p_stripe_price_id;
  insert into billing.plan_prices (stripe_price_id, plan_code, bill_interval, amount_cents)
  values (p_stripe_price_id, p_plan_code, p_interval, p_amount_cents)
  on conflict (stripe_price_id) do update set is_active = true;
end;
$$;

-- El precio de Stripe para cambiar de plan.
create or replace function billing.active_price_id(p_plan_code text, p_interval text)
returns text language sql stable security definer set search_path = '' as $$
  select stripe_price_id from billing.plan_prices where plan_code = p_plan_code and bill_interval = p_interval and is_active;
$$;

revoke all on function billing.prices_to_publish(), billing.save_plan_price(text, text, text, integer),
  billing.active_price_id(text, text) from public, anon, authenticated, service_role;
grant execute on function billing.prices_to_publish(), billing.save_plan_price(text, text, text, integer),
  billing.active_price_id(text, text) to service_role;
