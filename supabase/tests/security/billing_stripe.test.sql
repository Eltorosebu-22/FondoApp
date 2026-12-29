-- Matriz de acceso de la migración 10 (docs/security/access-matrix.md).
-- Todo corre en una transacción con rollback: no deja datos ni llama a Stripe.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.act_as(p_user_id uuid, p_extra jsonb default '{}') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    (jsonb_build_object('sub', p_user_id, 'role', 'authenticated') || p_extra)::text, true);
end $$;
create function tests.act_as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;
create function tests.act_as_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create temp table tap (n bigint generated always as identity, line text);
grant all on tap to public;
insert into tap (line) select plan(168);

reset role;
select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'wa@example.test', '{"full_name":"UA"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'wb@example.test', '{"full_name":"UB"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'wc@example.test', '{"full_name":"UC"}'),
  ('00000000-0000-4000-8000-0000000000d4', 'wd@example.test', '{"full_name":"UD"}'),
  ('00000000-0000-4000-8000-0000000000d5', 'we@example.test', '{"full_name":"UE"}'),
  ('00000000-0000-4000-8000-0000000000d6', 'wf@example.test', '{"full_name":"UF"}'),
  ('00000000-0000-4000-8000-0000000000d7', 'wg@example.test', '{"full_name":"UG"}'),
  ('00000000-0000-4000-8000-0000000000d8', 'wh@example.test', '{"full_name":"UH"}'),
  ('00000000-0000-4000-8000-0000000000d9', 'wm@example.test', '{"full_name":"UM"}');
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000d9', 'admin');
create temp table kv (k text primary key, v text);
grant all on kv to public;
update billing.plan_prices set is_active = false;
insert into billing.plan_prices values ('t_ms', 'starter', 'month', 24900), ('t_ys', 'starter', 'year', 249000), ('t_mp', 'pro', 'month', 54900), ('t_yp', 'pro', 'year', 549000);

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'ta', (select identity.become_coach())::text;

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'tb', (select identity.become_coach())::text;

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

-- códigos

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('TCODE', 'Gym', 20, null, 2, now() + interval '30 days')$q$, '42501', 'No autorizado', 'coach no crea códigos');
insert into tap (line) select throws_ok($q$select billing.set_referral_code_active('TCODE', false)$q$, '42501', 'No autorizado', 'coach no apaga códigos');
insert into tap (line) select throws_ok($q$select billing.clear_dispute('00000000-0000-4000-8000-0000000000d1')$q$, '42501', 'No autorizado', 'coach no libera contracargos');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('TCODE', 'Gym', 20, null, 2, now() + interval '30 days')$q$, '42501', 'No autorizado', 'atleta no crea códigos');
insert into tap (line) select throws_ok($q$select billing.set_referral_code_active('TCODE', false)$q$, '42501', 'No autorizado', 'atleta no apaga códigos');
insert into tap (line) select throws_ok($q$select billing.clear_dispute('00000000-0000-4000-8000-0000000000d1')$q$, '42501', 'No autorizado', 'atleta no libera contracargos');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('TCODE', 'Gym', 20, null, 2, now() + interval '30 days')$q$, '42501', 'No autorizado', 'admin sin 2FA no crea códigos');
insert into tap (line) select throws_ok($q$select billing.set_referral_code_active('TCODE', false)$q$, '42501', 'No autorizado', 'admin sin 2FA no apaga códigos');
insert into tap (line) select throws_ok($q$select billing.clear_dispute('00000000-0000-4000-8000-0000000000d1')$q$, '42501', 'No autorizado', 'admin sin 2FA no libera contracargos');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select billing.create_referral_code('tnorte', 'Gym', 20, null, 2, now() + interval '30 days')), 'TNORTE', 'admin crea código');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('TNORTE', 'Gym', 20, null, 2, now() + interval '30 days')$q$, '23505', null, 'código repetido');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('AB', 'Gym', 20, null, 2, now() + interval '30 days')$q$, '22023', null, 'código corto');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('AB-CD', 'Gym', 20, null, 2, now() + interval '30 days')$q$, '22023', null, 'código con signos');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('TX1', 'x', 95, null, 2, now() + interval '30 days')$q$, '22023', null, 'código 95 por ciento');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('TX12', 'x', 10, 500, 2, now() + interval '30 days')$q$, '22023', null, 'código dos descuentos');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('TX12', 'x', null, null, 2, now() + interval '30 days')$q$, '22023', null, 'código sin descuento');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('TX12', 'x', 10, null, 0, now() + interval '30 days')$q$, '22023', null, 'código cero usos');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('TX12', ' ', 20, null, 2, now() + interval '30 days')$q$, '22023', null, 'código sin dueño');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('TX12', 'x', 10, null, 5, now() + interval '-1 day')$q$, '22023', null, 'código vencido');
select billing.create_referral_code('TFIJO', 'Ana', null, 24500, 2, now() + interval '30 days');
select billing.create_referral_code('TCIEN', 'Beto', null, 10000, 2, now() + interval '30 days');

-- cotizar y aceptar

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select billing.get_quote('starter', 'month', null)$q$, '42501', 'No autorizado', 'atleta no cotiza');
insert into tap (line) select throws_ok($q$select billing.prepare_checkout('starter', 'month', null, 24900, 'v1', true)$q$, '42501', 'No autorizado', 'atleta no contrata');
insert into tap (line) select throws_ok($q$select billing.prepare_change('pro', 'month', 'v1', true)$q$, '42501', 'No autorizado', 'atleta no cambia plan');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws('/', q ->> 'plan_code', q ->> 'interval', q ->> 'trial_days', q ->> 'amount_cents') from (select billing.get_quote('starter', 'month', null) as q) x)::text, 'starter/month/30/24900', 'Starter mensual tiene prueba');
insert into tap (line) select is((select concat_ws('/', q ->> 'plan_code', q ->> 'interval', q ->> 'trial_days', q ->> 'amount_cents') from (select billing.get_quote('pro', 'month', null) as q) x)::text, 'pro/month/0/54900', 'Pro se paga desde hoy');
insert into tap (line) select is((select concat_ws('/', q ->> 'plan_code', q ->> 'interval', q ->> 'trial_days', q ->> 'amount_cents') from (select billing.get_quote('pro', 'year', null) as q) x)::text, 'pro/year/0/549000', 'anual se paga desde hoy');
insert into tap (line) select is((select concat_ws('/', q ->> 'plan_code', q ->> 'interval', q ->> 'trial_days', q ->> 'amount_cents') from (select billing.get_quote('starter', 'year', null) as q) x)::text, 'starter/year/0/249000', 'Starter anual no tiene prueba');
insert into tap (line) select is((select (select billing.get_quote('starter', 'month', 'tnorte')) ->> 'discount_cents')::text, '4980', 'descuento de 20 por ciento');
insert into tap (line) select is((select (select billing.get_quote('starter', 'month', 'NADA')) ->> 'error')::text, 'invalid_code', 'código inventado');
insert into tap (line) select is((select (select billing.get_quote('starter', 'month', 'TFIJO')) ->> 'error')::text, 'invalid_code', 'no deja menos de 10 pesos');
insert into tap (line) select throws_ok($q$select billing.prepare_checkout('starter', 'month', null, 24900, 'v1', false)$q$, '22023', null, 'sin aceptar no hay cobro');
insert into tap (line) select throws_ok($q$select billing.prepare_checkout('starter', 'month', null, 24900, 'v1', null)$q$, '22023', null, 'aceptación nula');
insert into tap (line) select is((select (select billing.prepare_checkout('starter', 'month', null, 100, 'v1', true)) ->> 'error')::text, 'price_changed', 'el precio debe ser el que vio');
insert into kv select 'c1', (select (select billing.prepare_checkout('starter', 'month', 'TNORTE', 19920, 'v1', true)) ->> 'consent_id')::text;
insert into tap (line) select is((select kind || amount_cents || '-' || discount_cents from billing.consents), 'trial24900-4980', 'se guarda lo aceptado');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from billing.consents), 0, 'B no ve lo que aceptó A');

-- prueba

reset role;
select set_config('role', 'service_role', true);
select billing.attach_customer((select v from kv where k = 'ta')::uuid, 't_cus_a');
select billing.attach_customer((select v from kv where k = 'tb')::uuid, 't_cus_b');
insert into tap (line) select is((select billing.attach_customer((select v from kv where k = 'ta')::uuid, 't_otro')), 't_cus_a', 'un solo cliente por coach');
insert into tap (line) select is((select (select billing.get_checkout_context((select v from kv where k = 'c1')::uuid)) ->> 'stripe_price_id')::text, 't_ms', 'contexto de pago');
insert into tap (line) select is((select (select billing.sync_subscription(jsonb_build_object('subscription_id', 't1', 'customer_id', 't_cus_a', 'status', 'trialing', 'price_id', 't_ms', 'consent_id', (select v from kv where k = 'c1')::uuid, 'card_fingerprint', 't_fp1', 'trial_end', now() + interval '30 days', 'current_period_end', now() + interval '30 days', 'fetched_at', now() + interval '1 seconds'))) ->> 'action')::text, 'apply_discount', 'el descuento se aplica ya empezada la prueba');
insert into tap (line) select is((select (select billing.sync_subscription(jsonb_build_object('subscription_id', 't1', 'customer_id', 't_cus_a', 'status', 'trialing', 'price_id', 't_ms', 'has_discount', true, 'trial_end', now() + interval '30 days', 'current_period_end', now() + interval '30 days', 'fetched_at', now() + interval '2 seconds'))) ->> 'action')::text, 'none', 'no se aplica dos veces');
select billing.record_movement('t1', 'paid', 't0', 'in_t0', 0, now());

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select plan_code || '/' || source || '/' || max_athletes || '/' || max_ai_drafts_month from billing.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid), 'starter/trial/15/0', 'prueba: 15 atletas y sin IA');
insert into tap (line) select is((select count(*)::int from billing.subscription_ledger where tenant_id = (select v from kv where k = 'ta')::uuid), 0, 'la factura de $0 no es un pago');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select (select billing.prepare_checkout('starter', 'month', null, 24900, 'v1', true)) ->> 'error')::text, 'already_subscribed', 'no contrata dos veces');
insert into tap (line) select is((select (select billing.prepare_change('pro', 'month', 'v1', true)) ->> 'when')::text, 'now', 'subir en la prueba es ahora');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'cb', (select (select billing.prepare_checkout('starter', 'month', null, 24900, 'v1', true)) ->> 'consent_id')::text;

reset role;
select set_config('role', 'service_role', true);
insert into tap (line) select is((select (select billing.sync_subscription(jsonb_build_object('subscription_id', 'tB', 'customer_id', 't_cus_b', 'status', 'trialing', 'price_id', 't_ms', 'consent_id', (select v from kv where k = 'cb')::uuid, 'card_fingerprint', 't_fp1', 'trial_end', now() + interval '30 days', 'current_period_end', now() + interval '30 days', 'fetched_at', now() + interval '3 seconds'))) ->> 'action')::text, 'cancel', 'misma tarjeta: se cancela');

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select plan_code || '/' || source || '/' || max_athletes || '/' || max_ai_drafts_month from billing.entitlements where tenant_id = (select v from kv where k = 'tb')::uuid), 'none/none/0/0', 'misma tarjeta: sin plan');

reset role;
select set_config('role', 'service_role', true);
select billing.sync_subscription(jsonb_build_object('subscription_id', 'tB', 'customer_id', 't_cus_b', 'status', 'canceled', 'price_id', 't_ms', 'current_period_end', now() + interval '30 days', 'fetched_at', now() + interval '4 seconds'));

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select rejected_reason from billing.subscriptions), 'card_already_used', 'B ve el motivo');
insert into tap (line) select is((select (select billing.get_quote('pro', 'year', null)) ->> 'trial_days')::text, '0', 'ya no tiene prueba');
insert into tap (line) select is((select count(*)::int from billing.subscriptions where tenant_id = (select v from kv where k = 'ta')::uuid), 0, 'B no ve la suscripción de A');

-- quien empezó pagando (tiene suscripción, pero nunca usó la prueba)
reset role;
select tests.act_as_postgres();
delete from billing.trials where tenant_id = (select v from kv where k = 'tb')::uuid;
insert into tap (line) select is((select billing.quote_for((select v from kv where k = 'tb')::uuid, 'starter', 'month', null) ->> 'trial_days'), '0', 'quien empezó pagando ya no tiene prueba');
insert into billing.trials (tenant_id) values ((select v from kv where k = 'tb')::uuid);

-- cobros

reset role;
select set_config('role', 'service_role', true);
select billing.sync_subscription(jsonb_build_object('subscription_id', 't1', 'customer_id', 't_cus_a', 'status', 'past_due', 'price_id', 't_ms', 'current_period_end', now() + interval '30 days', 'fetched_at', now() + interval '5 seconds'));

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select plan_code || '/' || source || '/' || max_athletes || '/' || max_ai_drafts_month from billing.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid), 'none/none/0/0', 'falla el primer cobro: sin gracia');

reset role;
select set_config('role', 'service_role', true);
select billing.record_movement('t1', 'failed', 'tf', 'in_tf', 24900, now());
select billing.sync_subscription(jsonb_build_object('subscription_id', 't1', 'customer_id', 't_cus_a', 'status', 'active', 'price_id', 't_ms', 'current_period_end', now() + interval '30 days', 'fetched_at', now() + interval '6 seconds'));
select billing.record_movement('t1', 'paid', 'tp1', 'in_tp1', 19920, now());
select billing.record_movement('t1', 'paid', 'tp1', 'in_tp1', 19920, now());
select billing.record_movement('t1', 'paid', 'tp2', 'in_tp2', 24900, now());

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select plan_code || '/' || source || '/' || max_athletes || '/' || max_ai_drafts_month from billing.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid), 'starter/subscription/15/15', 'paga: plan completo');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select in_trial || '/' || paid_coaches || '/' || paid_cents from billing.referral_report where code = 'TNORTE'), '0/1/19920', 'la recomendación cuenta solo el primer pago');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from billing.referral_report), 0, 'admin sin 2FA no ve el reporte');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from billing.subscription_ledger), 3, 'A ve sus movimientos sin repetir');
insert into tap (line) select is((select (select count(*) from billing.referral_codes)::int + (select count(*) from billing.referral_report)::int + (select count(*) from billing.referral_redemptions)::int), 0, 'coach no ve códigos ni reporte');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from billing.subscription_ledger), 0, 'B no ve pagos de A');

reset role;
select set_config('role', 'service_role', true);
select billing.sync_subscription(jsonb_build_object('subscription_id', 't1', 'customer_id', 't_cus_a', 'status', 'past_due', 'price_id', 't_ms', 'current_period_end', now() + interval '30 days', 'fetched_at', now() + interval '7 seconds'));

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select plan_code || '/' || source || '/' || max_athletes || '/' || max_ai_drafts_month from billing.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid), 'starter/subscription/15/15', 'ya pagó antes: tiene gracia');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select (select billing.prepare_change('pro', 'month', 'v1', true)) ->> 'error')::text, 'payment_due', 'con cobro pendiente no cambia');

reset role;
select tests.act_as_postgres();
update billing.subscriptions set grace_until = now() where stripe_subscription_id = 't1';
select billing.expire_grace();

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select plan_code || '/' || source || '/' || max_athletes || '/' || max_ai_drafts_month from billing.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid), 'none/none/0/0', 'termina la gracia');

-- cambios

reset role;
select set_config('role', 'service_role', true);
select billing.sync_subscription(jsonb_build_object('subscription_id', 't1', 'customer_id', 't_cus_a', 'status', 'active', 'price_id', 't_mp', 'current_period_end', now() + interval '30 days', 'fetched_at', now() + interval '8 seconds'));

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select (select billing.prepare_change('starter', 'month', 'v1', true)) ->> 'when')::text, 'period_end', 'bajar es al final');
insert into tap (line) select is((select (select billing.prepare_change('pro', 'year', 'v1', true)) ->> 'when')::text, 'now', 'pasar a anual es ahora');
insert into tap (line) select is((select (select billing.prepare_change('pro', 'month', 'v1', true)) ->> 'error')::text, 'same_plan', 'mismo plan');

reset role;
select set_config('role', 'service_role', true);
select billing.sync_subscription(jsonb_build_object('subscription_id', 't1', 'customer_id', 't_cus_a', 'status', 'canceled', 'price_id', 't_ms', 'fetched_at', now() - interval '1 day'));

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select plan_code || '/' || source || '/' || max_athletes || '/' || max_ai_drafts_month from billing.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid), 'pro/subscription/40/40', 'un aviso viejo no pisa');

reset role;
select set_config('role', 'service_role', true);
insert into tap (line) select is((select (select billing.sync_subscription(jsonb_build_object('subscription_id', 't2', 'customer_id', 't_cus_a', 'status', 'active', 'price_id', 't_ms', 'current_period_end', now() + interval '30 days', 'fetched_at', now() + interval '9 seconds'))) ->> 'action')::text, 'cancel', 'segunda suscripción: se cancela');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'elite', now() + interval '9 days');

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select plan_code || '/' || source || '/' || max_athletes || '/' || max_ai_drafts_month from billing.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid), 'elite/courtesy/100/100', 'gana el plan más alto');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.end_courtesy((select v from kv where k = 'ta')::uuid);

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select plan_code || '/' || source || '/' || max_athletes || '/' || max_ai_drafts_month from billing.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid), 'pro/subscription/40/40', 'vuelve al pagado');

-- contracargo

reset role;
select set_config('role', 'service_role', true);
insert into tap (line) select is((select (select billing.record_movement('t1', 'disputed', 'td', 'in_td', 54900, now())) ->> 'action')::text, 'cancel', 'contracargo: se cancela');
select billing.sync_subscription(jsonb_build_object('subscription_id', 't1', 'customer_id', 't_cus_a', 'status', 'active', 'price_id', 't_mp', 'current_period_end', now() + interval '30 days', 'fetched_at', now() + interval '10 seconds'));

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select plan_code || '/' || source || '/' || max_athletes || '/' || max_ai_drafts_month from billing.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid), 'none/none/0/0', 'contracargo: sin plan');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select (select billing.prepare_checkout('pro', 'month', null, 54900, 'v1', true)) ->> 'error')::text, 'disputed', 'no contrata hasta que lo permitan');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select lives_ok($q$select billing.clear_dispute((select v from kv where k = 'ta')::uuid)$q$, 'admin lo permite');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c3', (select (select billing.prepare_checkout('pro', 'month', null, 54900, 'v1', true)) ->> 'consent_id')::text;
insert into tap (line) select isnt((select v from kv where k = 'c3'), null, 'ya puede contratar');
insert into tap (line) select is((select (select billing.get_quote('starter', 'month', 'TCIEN')) ->> 'error')::text, 'invalid_code', 'un solo código en la vida');

-- precios

reset role;
select set_config('role', 'service_role', true);
select billing.save_plan_price('t_mp2', 'pro', 'month', 59900);
insert into tap (line) select is((select billing.active_price_id('pro', 'month')), 't_mp2', 'precio nuevo queda activo');

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from billing.plan_prices where plan_code = 'pro' and bill_interval = 'month' and is_active), 1, 'solo uno activo por plan');

-- avisos

reset role;
select set_config('role', 'service_role', true);
insert into tap (line) select is((select billing.receive_stripe_event('t_evt', 'invoice.paid', 'x')), true, 'aviso nuevo');
insert into tap (line) select is((select billing.receive_stripe_event('t_evt', 'invoice.paid', 'x')), false, 'aviso repetido');
insert into tap (line) select is((select count(*)::int from billing.claim_stripe_events(50) where id = 't_evt'), 1, 'se toma');
insert into tap (line) select is((select count(*)::int from billing.claim_stripe_events(50) where id = 't_evt'), 0, 'no se toma dos veces');

-- cuenta desactivada
select billing.sync_subscription(jsonb_build_object('subscription_id', 't5', 'customer_id', 't_cus_b', 'status', 'active', 'price_id', 't_ms', 'current_period_end', now() + interval '30 days', 'fetched_at', now() + interval '11 seconds'));

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select identity.deactivate_user('00000000-0000-4000-8000-0000000000d2');

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select set_config('role', 'service_role', true);
insert into tap (line) select is((select count(*)::int from billing.subscriptions_to_check(50) x where x = 't5'), 1, 'hay que cancelarla');
insert into tap (line) select is((select (select billing.sync_subscription(jsonb_build_object('subscription_id', 't5', 'customer_id', 't_cus_b', 'status', 'active', 'price_id', 't_ms', 'current_period_end', now() + interval '30 days', 'fetched_at', now() + interval '12 seconds'))) ->> 'action')::text, 'cancel', 'se deja de cobrar');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select billing.get_quote('starter', 'month', null)$q$, '42501', 'No autorizado', 'desactivado no cotiza');

-- cerrado

reset role;
select tests.act_as_postgres();
insert into tap (line) select throws_ok($q$update billing.subscription_ledger set amount_cents = 1$q$, '42501', null, 'el ledger no se edita');
insert into tap (line) select throws_ok($q$delete from billing.subscription_ledger$q$, '42501', null, 'el ledger no se borra');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select billing.sync_subscription('{}')$q$, '42501', null, 'coach cerrado: select billing.sync_subscription({})');
insert into tap (line) select throws_ok($q$select billing.record_movement('a', 'paid', 'a', 'a', 1, now())$q$, '42501', null, 'coach cerrado: select billing.record_movement(a, paid, a,');
insert into tap (line) select throws_ok($q$select billing.receive_stripe_event('a', 'a', 'a')$q$, '42501', null, 'coach cerrado: select billing.receive_stripe_event(a, a, a');
insert into tap (line) select throws_ok($q$select billing.claim_stripe_events(1)$q$, '42501', null, 'coach cerrado: select billing.claim_stripe_events(1)');
insert into tap (line) select throws_ok($q$select billing.finish_stripe_event('a')$q$, '42501', null, 'coach cerrado: select billing.finish_stripe_event(a)');
insert into tap (line) select throws_ok($q$select billing.attach_customer(gen_random_uuid(), 'x')$q$, '42501', null, 'coach cerrado: select billing.attach_customer(gen_random_uuid()');
insert into tap (line) select throws_ok($q$select billing.get_checkout_context(gen_random_uuid())$q$, '42501', null, 'coach cerrado: select billing.get_checkout_context(gen_random_u');
insert into tap (line) select throws_ok($q$select billing.dispute_won('a')$q$, '42501', null, 'coach cerrado: select billing.dispute_won(a)');
insert into tap (line) select throws_ok($q$select billing.subscriptions_to_check(1)$q$, '42501', null, 'coach cerrado: select billing.subscriptions_to_check(1)');
insert into tap (line) select throws_ok($q$select billing.wake_worker()$q$, '42501', null, 'coach cerrado: select billing.wake_worker()');
insert into tap (line) select throws_ok($q$select billing.expire_grace()$q$, '42501', null, 'coach cerrado: select billing.expire_grace()');
insert into tap (line) select throws_ok($q$select billing.quote_for(gen_random_uuid(), 'pro', 'month', null)$q$, '42501', null, 'coach cerrado: select billing.quote_for(gen_random_uuid(), pro');
insert into tap (line) select throws_ok($q$select billing.prices_to_publish()$q$, '42501', null, 'coach cerrado: select billing.prices_to_publish()');
insert into tap (line) select throws_ok($q$select billing.save_plan_price('x', 'pro', 'month', 1)$q$, '42501', null, 'coach cerrado: select billing.save_plan_price(x, pro, mont');
insert into tap (line) select throws_ok($q$select billing.active_price_id('pro', 'month')$q$, '42501', null, 'coach cerrado: select billing.active_price_id(pro, month)');
insert into tap (line) select throws_ok($q$select 1 from billing.trial_cards$q$, '42501', null, 'coach cerrado: select 1 from billing.trial_cards');
insert into tap (line) select throws_ok($q$select 1 from billing.trials$q$, '42501', null, 'coach cerrado: select 1 from billing.trials');
insert into tap (line) select throws_ok($q$select 1 from billing.customers$q$, '42501', null, 'coach cerrado: select 1 from billing.customers');
insert into tap (line) select throws_ok($q$select 1 from billing.plan_prices$q$, '42501', null, 'coach cerrado: select 1 from billing.plan_prices');
insert into tap (line) select throws_ok($q$select 1 from billing.stripe_events$q$, '42501', null, 'coach cerrado: select 1 from billing.stripe_events');
insert into tap (line) select throws_ok($q$update billing.subscriptions set plan_code = 'elite'$q$, '42501', null, 'coach cerrado: update billing.subscriptions set plan_code = el');
insert into tap (line) select throws_ok($q$insert into billing.subscription_ledger (kind) values ('paid')$q$, '42501', null, 'coach cerrado: insert into billing.subscription_ledger (kind) v');
insert into tap (line) select throws_ok($q$update billing.referral_codes set max_uses = 1$q$, '42501', null, 'coach cerrado: update billing.referral_codes set max_uses = 1');
insert into tap (line) select throws_ok($q$delete from billing.consents$q$, '42501', null, 'coach cerrado: delete from billing.consents');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select billing.sync_subscription('{}')$q$, '42501', null, 'admin cerrado: select billing.sync_subscription({})');
insert into tap (line) select throws_ok($q$select billing.record_movement('a', 'paid', 'a', 'a', 1, now())$q$, '42501', null, 'admin cerrado: select billing.record_movement(a, paid, a,');
insert into tap (line) select throws_ok($q$select billing.receive_stripe_event('a', 'a', 'a')$q$, '42501', null, 'admin cerrado: select billing.receive_stripe_event(a, a, a');
insert into tap (line) select throws_ok($q$select billing.claim_stripe_events(1)$q$, '42501', null, 'admin cerrado: select billing.claim_stripe_events(1)');
insert into tap (line) select throws_ok($q$select billing.finish_stripe_event('a')$q$, '42501', null, 'admin cerrado: select billing.finish_stripe_event(a)');
insert into tap (line) select throws_ok($q$select billing.attach_customer(gen_random_uuid(), 'x')$q$, '42501', null, 'admin cerrado: select billing.attach_customer(gen_random_uuid()');
insert into tap (line) select throws_ok($q$select billing.get_checkout_context(gen_random_uuid())$q$, '42501', null, 'admin cerrado: select billing.get_checkout_context(gen_random_u');
insert into tap (line) select throws_ok($q$select billing.dispute_won('a')$q$, '42501', null, 'admin cerrado: select billing.dispute_won(a)');
insert into tap (line) select throws_ok($q$select billing.subscriptions_to_check(1)$q$, '42501', null, 'admin cerrado: select billing.subscriptions_to_check(1)');
insert into tap (line) select throws_ok($q$select billing.wake_worker()$q$, '42501', null, 'admin cerrado: select billing.wake_worker()');
insert into tap (line) select throws_ok($q$select billing.expire_grace()$q$, '42501', null, 'admin cerrado: select billing.expire_grace()');
insert into tap (line) select throws_ok($q$select billing.quote_for(gen_random_uuid(), 'pro', 'month', null)$q$, '42501', null, 'admin cerrado: select billing.quote_for(gen_random_uuid(), pro');
insert into tap (line) select throws_ok($q$select billing.prices_to_publish()$q$, '42501', null, 'admin cerrado: select billing.prices_to_publish()');
insert into tap (line) select throws_ok($q$select billing.save_plan_price('x', 'pro', 'month', 1)$q$, '42501', null, 'admin cerrado: select billing.save_plan_price(x, pro, mont');
insert into tap (line) select throws_ok($q$select billing.active_price_id('pro', 'month')$q$, '42501', null, 'admin cerrado: select billing.active_price_id(pro, month)');
insert into tap (line) select throws_ok($q$select 1 from billing.trial_cards$q$, '42501', null, 'admin cerrado: select 1 from billing.trial_cards');
insert into tap (line) select throws_ok($q$select 1 from billing.trials$q$, '42501', null, 'admin cerrado: select 1 from billing.trials');
insert into tap (line) select throws_ok($q$select 1 from billing.customers$q$, '42501', null, 'admin cerrado: select 1 from billing.customers');
insert into tap (line) select throws_ok($q$select 1 from billing.plan_prices$q$, '42501', null, 'admin cerrado: select 1 from billing.plan_prices');
insert into tap (line) select throws_ok($q$select 1 from billing.stripe_events$q$, '42501', null, 'admin cerrado: select 1 from billing.stripe_events');
insert into tap (line) select throws_ok($q$update billing.subscriptions set plan_code = 'elite'$q$, '42501', null, 'admin cerrado: update billing.subscriptions set plan_code = el');
insert into tap (line) select throws_ok($q$insert into billing.subscription_ledger (kind) values ('paid')$q$, '42501', null, 'admin cerrado: insert into billing.subscription_ledger (kind) v');
insert into tap (line) select throws_ok($q$update billing.referral_codes set max_uses = 1$q$, '42501', null, 'admin cerrado: update billing.referral_codes set max_uses = 1');
insert into tap (line) select throws_ok($q$delete from billing.consents$q$, '42501', null, 'admin cerrado: delete from billing.consents');

select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select billing.sync_subscription('{}')$q$, '42501', null, 'anon: select billing.sync_subscription({})');
insert into tap (line) select throws_ok($q$select billing.record_movement('a', 'paid', 'a', 'a', 1, now())$q$, '42501', null, 'anon: select billing.record_movement(a, paid, a,');
insert into tap (line) select throws_ok($q$select billing.receive_stripe_event('a', 'a', 'a')$q$, '42501', null, 'anon: select billing.receive_stripe_event(a, a, a');
insert into tap (line) select throws_ok($q$select billing.claim_stripe_events(1)$q$, '42501', null, 'anon: select billing.claim_stripe_events(1)');
insert into tap (line) select throws_ok($q$select billing.finish_stripe_event('a')$q$, '42501', null, 'anon: select billing.finish_stripe_event(a)');
insert into tap (line) select throws_ok($q$select billing.attach_customer(gen_random_uuid(), 'x')$q$, '42501', null, 'anon: select billing.attach_customer(gen_random_uuid()');
insert into tap (line) select throws_ok($q$select billing.get_checkout_context(gen_random_uuid())$q$, '42501', null, 'anon: select billing.get_checkout_context(gen_random_u');
insert into tap (line) select throws_ok($q$select billing.dispute_won('a')$q$, '42501', null, 'anon: select billing.dispute_won(a)');
insert into tap (line) select throws_ok($q$select billing.subscriptions_to_check(1)$q$, '42501', null, 'anon: select billing.subscriptions_to_check(1)');
insert into tap (line) select throws_ok($q$select billing.wake_worker()$q$, '42501', null, 'anon: select billing.wake_worker()');
insert into tap (line) select throws_ok($q$select billing.expire_grace()$q$, '42501', null, 'anon: select billing.expire_grace()');
insert into tap (line) select throws_ok($q$select billing.quote_for(gen_random_uuid(), 'pro', 'month', null)$q$, '42501', null, 'anon: select billing.quote_for(gen_random_uuid(), pro');
insert into tap (line) select throws_ok($q$select billing.prices_to_publish()$q$, '42501', null, 'anon: select billing.prices_to_publish()');
insert into tap (line) select throws_ok($q$select billing.save_plan_price('x', 'pro', 'month', 1)$q$, '42501', null, 'anon: select billing.save_plan_price(x, pro, mont');
insert into tap (line) select throws_ok($q$select billing.active_price_id('pro', 'month')$q$, '42501', null, 'anon: select billing.active_price_id(pro, month)');
insert into tap (line) select throws_ok($q$select 1 from billing.trial_cards$q$, '42501', null, 'anon: select 1 from billing.trial_cards');
insert into tap (line) select throws_ok($q$select 1 from billing.trials$q$, '42501', null, 'anon: select 1 from billing.trials');
insert into tap (line) select throws_ok($q$select 1 from billing.customers$q$, '42501', null, 'anon: select 1 from billing.customers');
insert into tap (line) select throws_ok($q$select 1 from billing.plan_prices$q$, '42501', null, 'anon: select 1 from billing.plan_prices');
insert into tap (line) select throws_ok($q$select 1 from billing.stripe_events$q$, '42501', null, 'anon: select 1 from billing.stripe_events');
insert into tap (line) select throws_ok($q$update billing.subscriptions set plan_code = 'elite'$q$, '42501', null, 'anon: update billing.subscriptions set plan_code = el');
insert into tap (line) select throws_ok($q$insert into billing.subscription_ledger (kind) values ('paid')$q$, '42501', null, 'anon: insert into billing.subscription_ledger (kind) v');
insert into tap (line) select throws_ok($q$update billing.referral_codes set max_uses = 1$q$, '42501', null, 'anon: update billing.referral_codes set max_uses = 1');
insert into tap (line) select throws_ok($q$delete from billing.consents$q$, '42501', null, 'anon: delete from billing.consents');
insert into tap (line) select throws_ok($q$select billing.get_quote('starter', 'month', null)$q$, '42501', null, 'anon: select billing.get_quote(starter, month, nul');
insert into tap (line) select throws_ok($q$select billing.prepare_checkout('starter', 'month', null, 1, 'v1', true)$q$, '42501', null, 'anon: select billing.prepare_checkout(starter, mont');
insert into tap (line) select throws_ok($q$select billing.prepare_change('pro', 'month', 'v1', true)$q$, '42501', null, 'anon: select billing.prepare_change(pro, month, v');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('TX12', 'Gym', 20, null, 2, now() + interval '30 days')$q$, '42501', null, 'anon: select billing.create_referral_code(TX12, Gym');
insert into tap (line) select throws_ok($q$select 1 from billing.subscriptions$q$, '42501', null, 'anon: select 1 from billing.subscriptions');
insert into tap (line) select throws_ok($q$select 1 from billing.referral_report$q$, '42501', null, 'anon: select 1 from billing.referral_report');

reset role;
select set_config('role', 'service_role', true);
insert into tap (line) select throws_ok($q$select 1 from billing.subscriptions$q$, '42501', null, 'service_role cerrado: select 1 from billing.subscriptions');
insert into tap (line) select throws_ok($q$update billing.entitlements set plan_code = 'elite'$q$, '42501', null, 'service_role cerrado: update billing.entitlements set plan_code = eli');
insert into tap (line) select throws_ok($q$select billing.get_quote('starter', 'month', null)$q$, '42501', null, 'service_role cerrado: select billing.get_quote(starter, month, nul');
insert into tap (line) select throws_ok($q$select billing.create_referral_code('TX12', 'Gym', 20, null, 2, now() + interval '30 days')$q$, '42501', null, 'service_role cerrado: select billing.create_referral_code(TX12, Gym');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy(gen_random_uuid(), 'pro', now())$q$, '42501', null, 'service_role cerrado: select billing.grant_courtesy(gen_random_uuid(),');

reset role;

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'billing' and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no ejecuta nada');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'billing' and c.relkind = 'r' and not c.relrowsecurity), 0, 'toda tabla tiene RLS');
insert into tap (line) select is((select count(*)::int from cron.job where jobname in ('expire-billing-grace', 'wake-billing-worker') and active), 2, 'tareas programadas');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
