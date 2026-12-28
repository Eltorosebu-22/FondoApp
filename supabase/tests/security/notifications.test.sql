-- Matriz de acceso de la migración 14 (docs/security/access-matrix.md).
-- Todo corre en una transacción con rollback: no deja datos.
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
insert into tap (line) select plan(160);

reset role;
select tests.act_as_postgres();
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'na@example.test', now(), '{"full_name":"UA"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'nb@example.test', now(), '{"full_name":"UB"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'nc@example.test', now(), '{"full_name":"UC"}'),
  ('00000000-0000-4000-8000-0000000000d4', 'nd@example.test', now(), '{"full_name":"UD"}'),
  ('00000000-0000-4000-8000-0000000000d5', 'ne@example.test', now(), '{"full_name":"UE"}'),
  ('00000000-0000-4000-8000-0000000000d6', 'nf@example.test', now(), '{"full_name":"UF"}'),
  ('00000000-0000-4000-8000-0000000000d7', 'ng@example.test', now(), '{"full_name":"UG"}'),
  ('00000000-0000-4000-8000-0000000000d8', 'nh@example.test', now(), '{"full_name":"UH"}'),
  ('00000000-0000-4000-8000-0000000000d9', 'nm@example.test', now(), '{"full_name":"UM"}');
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000d9', 'admin');
create temp table kv (k text primary key, v text);
grant all on kv to public;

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

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'starter', now() + interval '30 days');

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

-- teléfonos

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select notifications.register_push_token('ExponentPushToken[prueba-afondo-1]', 'ios')$q$, 'A registra su teléfono');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select notifications.register_push_token('ExponentPushToken[prueba-afondo-3]', 'ios')$q$, 'C registra su teléfono');
insert into tap (line) select throws_ok($q$select notifications.register_push_token('abc', 'ios')$q$, '22023', null, 'token inventado');
insert into tap (line) select throws_ok($q$select notifications.register_push_token('ExponentPushToken[prueba-afondo-9]', 'web')$q$, '22023', null, 'plataforma inventada');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
select notifications.register_push_token('ExponentPushToken[prueba-afondo-3]', 'ios');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select notifications.remove_push_token('ExponentPushToken[prueba-afondo-3]');

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select user_id from notifications.push_tokens where token = 'ExponentPushToken[prueba-afondo-3]'), '00000000-0000-4000-8000-0000000000d4'::uuid, 'el teléfono es de quien inició sesión y otro no lo quita');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select notifications.register_push_token('ExponentPushToken[prueba-afondo-3]', 'ios');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
select notifications.register_push_token('ExponentPushToken[prueba-afondo-20]', 'ios');
select notifications.register_push_token('ExponentPushToken[prueba-afondo-21]', 'ios');
select notifications.register_push_token('ExponentPushToken[prueba-afondo-22]', 'ios');
select notifications.register_push_token('ExponentPushToken[prueba-afondo-23]', 'ios');
select notifications.register_push_token('ExponentPushToken[prueba-afondo-24]', 'ios');
select notifications.register_push_token('ExponentPushToken[prueba-afondo-25]', 'ios');
select notifications.register_push_token('ExponentPushToken[prueba-afondo-26]', 'ios');

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from notifications.push_tokens where user_id = '00000000-0000-4000-8000-0000000000d4'), 5, 'máximo 5 teléfonos');

-- eventos

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c1', (select code from roster.create_invite_code('x'))::text;

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'c1'));

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select coalesce(string_agg(title, '|' order by title), '') from notifications.notices where user_id = '00000000-0000-4000-8000-0000000000d1'), 'UC ya es tu atleta', 'la coach se entera');
insert into tap (line) select is((select count(*)::int from notifications.deliveries where user_id = '00000000-0000-4000-8000-0000000000d1' and channel = 'push'), 0, 'sin sonar');

reset role;
select tests.act_as_postgres();
delete from notifications.deliveries where template <> 'charge_notice';
delete from notifications.notices;

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.create_appointment('60000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000d3', date_trunc('minute', now()) + interval '200 hours', 60, 'video', null, null, 8);

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select coalesce(string_agg(title, '|' order by title), '') from notifications.notices where user_id = '00000000-0000-4000-8000-0000000000d3'), 'UA te agendó una cita', '8 semanas, un aviso');
insert into tap (line) select is((select count(*)::int from notifications.deliveries where user_id = '00000000-0000-4000-8000-0000000000d3' and channel = 'push'), 1, 'y suena una vez');

reset role;
select tests.act_as_postgres();
delete from notifications.deliveries where template <> 'charge_notice';
delete from notifications.notices;

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.create_appointment('60000000-0000-4000-8000-000000000020', '00000000-0000-4000-8000-0000000000d3', date_trunc('minute', now()) + interval '30 hours', 60, 'video', null, null, 1);

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as_postgres();
delete from notifications.deliveries where template <> 'charge_notice';
delete from notifications.notices;

reset role;
select tests.act_as_postgres();
update scheduling.appointments set starts_at = now() + interval '23 hours 50 minutes', ends_at = now() + interval '25 hours', created_at = now() - interval '3 days' where id = '60000000-0000-4000-8000-000000000020';
select notifications.queue_reminders();
select notifications.queue_reminders();
insert into tap (line) select is((select coalesce(string_agg(title, '|' order by title), '') from notifications.notices where user_id = '00000000-0000-4000-8000-0000000000d3'), 'Tu cita con UA es mañana', 'recordatorio de un día antes, una vez');
insert into tap (line) select is((select count(*)::int from notifications.deliveries where user_id = '00000000-0000-4000-8000-0000000000d3' and channel = 'email'), 1, 'un correo');

reset role;
select tests.act_as_postgres();
delete from notifications.deliveries where template <> 'charge_notice';
delete from notifications.notices;

reset role;
select tests.act_as_postgres();
update auth.users set email_confirmed_at = null where id = '00000000-0000-4000-8000-0000000000d3';
select notifications.queue_reminders();
insert into tap (line) select is((select count(*)::int from notifications.deliveries where user_id = '00000000-0000-4000-8000-0000000000d3' and channel = 'email'), 0, 'correo sin confirmar: no se manda');
update auth.users set email_confirmed_at = now() where id = '00000000-0000-4000-8000-0000000000d3';

reset role;
select tests.act_as_postgres();
delete from notifications.deliveries where template <> 'charge_notice';
delete from notifications.notices;
insert into notifications.deliveries (user_id, channel, template, payload, dedupe_key, expires_at) select gen_random_uuid(), 'email', 'appointment_reminder', '{}', 'x', now() + interval '1 day' from generate_series(1, 80);
select notifications.queue_reminders();
insert into tap (line) select is((select count(*)::int from notifications.deliveries where user_id = '00000000-0000-4000-8000-0000000000d3' and channel = 'email'), 0, 'tope de 80 correos al día');

reset role;
select tests.act_as_postgres();
delete from notifications.deliveries where template <> 'charge_notice';
delete from notifications.notices;
insert into notifications.deliveries (user_id, channel, template, payload, dedupe_key, expires_at) select '00000000-0000-4000-8000-0000000000d3', 'push', 'push', '{}', 'p' || g, now() + interval '1 day' from generate_series(1, 50) g;
select notifications.queue_reminders();
insert into tap (line) select is((select count(*)::int from notifications.deliveries where user_id = '00000000-0000-4000-8000-0000000000d3' and channel = 'push'), 50, 'tope de 50 al teléfono');

reset role;
select tests.act_as_postgres();
delete from notifications.deliveries where template <> 'charge_notice';
delete from notifications.notices;

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select notifications.save_preferences(false, false, false);

reset role;
select tests.act_as_postgres();
select notifications.queue_reminders();
insert into tap (line) select is((select coalesce(string_agg(title, '|' order by title), '') from notifications.notices where user_id = '00000000-0000-4000-8000-0000000000d3'), '', 'recordatorios silenciados');
insert into tap (line) select is((select count(*)::int from notifications.deliveries where user_id = '00000000-0000-4000-8000-0000000000d3' and channel = 'email'), 0, 'correo silenciado');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.cancel_appointment('60000000-0000-4000-8000-000000000020');

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select coalesce(string_agg(title, '|' order by title), '') from notifications.notices where user_id = '00000000-0000-4000-8000-0000000000d3'), 'Se canceló tu cita con UA', 'la cancelación llega aunque silencie');
insert into tap (line) select is((select count(*)::int from notifications.deliveries where user_id = '00000000-0000-4000-8000-0000000000d3' and channel = 'push'), 1, 'y suena');
insert into tap (line) select is((select count(*)::int from notifications.deliveries where user_id = '00000000-0000-4000-8000-0000000000d3' and channel = 'email'), 0, 'sin correo');

-- ajustes del coach

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select notifications.save_coach_settings('{"coach_workout_done": true, "athlete_before_hours": 6}')$q$, 'la coach guarda sus ajustes');
insert into tap (line) select is((select athlete_before_hours || coach_workout_done::text || coach_morning::text from notifications.coach_settings), '6truetrue', 'cambia solo lo enviado');
insert into tap (line) select throws_ok($q$select notifications.save_coach_settings('{"athlete_before_hours": 5}')$q$, '22023', null, '5 horas no existe');
insert into tap (line) select throws_ok($q$select notifications.save_coach_settings('{"otro": 1}')$q$, '22023', null, 'campo inventado');
insert into tap (line) select throws_ok($q$select notifications.save_coach_settings('{"coach_user_id": "00000000-0000-4000-8000-0000000000d2"}')$q$, '22023', null, 'no cambia de dueño');
insert into tap (line) select throws_ok($q$select notifications.save_coach_settings('{"tenant_id": null}')$q$, '22023', null, 'ni de negocio');
insert into tap (line) select throws_ok($q$select notifications.save_coach_settings('{"coach_morning": null}')$q$, '22023', null, 'vacío');
insert into tap (line) select throws_ok($q$select notifications.save_coach_settings('[]')$q$, '22023', null, 'no es objeto');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select athlete_before_hours::int from notifications.coach_settings), 2, 'B solo ve los suyos');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select notifications.save_coach_settings('{}')$q$, '42501', 'No autorizado', 'atleta no cambia ajustes');
insert into tap (line) select is((select count(*)::int from notifications.coach_settings), 0, 'ni los ve');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select notifications.save_coach_settings('{}')$q$, '42501', 'No autorizado', 'admin tampoco');
insert into tap (line) select is((select count(*)::int from notifications.coach_settings), 0, 'admin no ve ajustes');

-- quién lee avisos

reset role;
select tests.act_as_postgres();
delete from notifications.deliveries where template <> 'charge_notice';
delete from notifications.notices;
insert into notifications.notices (user_id, category, title, dedupe_key) values ('00000000-0000-4000-8000-0000000000d3', 'workouts', 'r', '1'), ('00000000-0000-4000-8000-0000000000d3', 'appointments', 'c', '2'), ('00000000-0000-4000-8000-0000000000d1', 'athletes', 's', '3');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from notifications.notices where user_id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d4')), 2, 'cada quien los suyos');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from notifications.notices where user_id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d4')), 1, 'la coach no lee los de su atleta');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from notifications.notices where user_id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d4')), 0, 'otro coach nada');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from notifications.notices where user_id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d4')), 2, 'admin lee los de todos');
insert into tap (line) select is((select count(*)::int from notifications.notices where user_id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d4') and category = 'appointments'), 0, 'menos los de citas');
select notifications.mark_notices_read();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from notifications.notices where user_id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d4')), 0, 'admin sin 2FA nada');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select notifications.mark_notices_read();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from notifications.notices where user_id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d4') and read_at is null), 2, 'nadie marca los de otro');
select notifications.mark_notices_read();
insert into tap (line) select is((select count(*)::int from notifications.notices where user_id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d4') and read_at is null), 0, 'marca los suyos');
insert into tap (line) select is((select reminders from notifications.preferences), false, 'lee sus preferencias');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from notifications.preferences), 0, 'no las de otro');

-- cobros

reset role;
select tests.act_as_postgres();
insert into billing.consents (tenant_id, user_id, kind, plan_code, bill_interval, amount_cents, discount_cents, first_charge_at, terms_version) values ((select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d1', 'trial', 'starter', 'month', 24900, 4980, now(), 'v1');
insert into billing.subscriptions (stripe_subscription_id, tenant_id, plan_code, bill_interval, status, trial_ends_at, current_period_end, synced_at) values ('sub_prueba_avisos', (select v from kv where k = 'ta')::uuid, 'starter', 'month', 'trialing', now() + interval '8 days', now() + interval '8 days', now());
select notifications.queue_charge_notices();
insert into tap (line) select is((select count(*)::int from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos'), 0, '8 días antes todavía no');
update billing.subscriptions set trial_ends_at = now() + interval '6 days 23 hours' where stripe_subscription_id = 'sub_prueba_avisos';
select notifications.queue_charge_notices();
select notifications.queue_charge_notices();
insert into tap (line) select is((select count(*)::int from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos'), 1, '7 días antes, uno');
insert into tap (line) select is((select kind || amount_cents from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos'), 'trial_end19920', 'con el monto real a cobrar');
update billing.subscriptions set status = 'active', trial_ends_at = null, current_period_end = now() + interval '6 days' where stripe_subscription_id = 'sub_prueba_avisos';
select notifications.queue_charge_notices();
insert into tap (line) select is((select count(*)::int from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos' and kind = 'renewal' and amount_cents = 24900), 1, 'renovación, precio completo');
update billing.subscriptions set cancel_at_period_end = true, current_period_end = now() + interval '3 days' where stripe_subscription_id = 'sub_prueba_avisos';
select notifications.queue_charge_notices();
insert into tap (line) select is((select count(*)::int from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos'), 2, 'si canceló no se avisa');

reset role;
select tests.act_as_postgres();
insert into kv select 'n1', (select id from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos' and kind = 'trial_end')::text;

reset role;
set local role service_role;
insert into kv select 'cl' || row_number() over (), template || '|' || email from notifications.claim_deliveries(100) where email = 'na@example.test';
insert into tap (line) select is((select v from kv where k = 'cl1'), 'charge_notice|na@example.test', 'el servidor toma el cobro con su correo');
insert into tap (line) select is((select count(*)::int from notifications.claim_deliveries(100) where email = 'na@example.test'), 0, 'no se toma dos veces');
select notifications.finish_delivery((select v from kv where k = 'n1')::uuid, null, '{"email_to":"na@example.test","subject":"S","body":"T","provider_id":"re_prueba_afondo"}');
select notifications.record_email_result((select v from kv where k = 'n1')::uuid, 'delivered', now());
select notifications.record_email_result((select v from kv where k = 'n1')::uuid, 'delivered', now() + interval '1 day');

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select subject || body || (delivered_at = now()) || (sent_at is not null) from notifications.charge_notices where id = (select v from kv where k = 'n1')::uuid), 'STtruetrue', 'queda la prueba completa');
insert into tap (line) select throws_ok($q$update notifications.charge_notices set body = 'x' where id = (select v from kv where k = 'n1')::uuid$q$, '42501', 'El registro de avisos de cobro no se edita ni se borra', 'enviado no se edita');
insert into tap (line) select throws_ok($q$update notifications.charge_notices set delivered_at = null where id = (select v from kv where k = 'n1')::uuid$q$, '42501', 'El registro de avisos de cobro no se edita ni se borra', 'ni se quita que llegó');
insert into tap (line) select throws_ok($q$delete from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos'$q$, '42501', 'El registro de avisos de cobro no se edita ni se borra', 'no se borra');
update notifications.deliveries set created_at = now() - interval '1 year' where template = 'charge_notice';
select notifications.purge_old();
insert into tap (line) select is((select count(*)::int from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos'), 2, 'la limpieza los conserva');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos'), 2, 'la coach ve los suyos');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos'), 0, 'otro coach no');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos'), 0, 'atleta no');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos'), 2, 'admin sí');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from notifications.charge_notices where stripe_subscription_id = 'sub_prueba_avisos'), 0, 'admin sin 2FA no');

-- cuenta desactivada

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select identity.deactivate_user('00000000-0000-4000-8000-0000000000d3');

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from notifications.push_tokens where user_id = '00000000-0000-4000-8000-0000000000d3'), 0, 'sus teléfonos se borran');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select notifications.register_push_token('ExponentPushToken[prueba-afondo-3]', 'ios')$q$, '42501', 'No autorizado', 'no registra otro');
insert into tap (line) select throws_ok($q$select notifications.save_preferences(true, true, true)$q$, '42501', 'No autorizado', 'ni guarda preferencias');

-- cerrado

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select 1 from notifications.deliveries$q$, '42501', null, 'coach cerrado: select 1 from notifications.deliveries');
insert into tap (line) select throws_ok($q$select 1 from notifications.push_tokens$q$, '42501', null, 'coach cerrado: select 1 from notifications.push_tokens');
insert into tap (line) select throws_ok($q$select 1 from notifications.push_tickets$q$, '42501', null, 'coach cerrado: select 1 from notifications.push_tickets');
insert into tap (line) select throws_ok($q$select 1 from notifications.inbox$q$, '42501', null, 'coach cerrado: select 1 from notifications.inbox');
insert into tap (line) select throws_ok($q$insert into notifications.notices (user_id) values (gen_random_uuid())$q$, '42501', null, 'coach cerrado: insert into notifications.notices (user_id) values (gen');
insert into tap (line) select throws_ok($q$update notifications.notices set read_at = null$q$, '42501', null, 'coach cerrado: update notifications.notices set read_at = null');
insert into tap (line) select throws_ok($q$delete from notifications.charge_notices$q$, '42501', null, 'coach cerrado: delete from notifications.charge_notices');
insert into tap (line) select throws_ok($q$update notifications.coach_settings set coach_morning = true$q$, '42501', null, 'coach cerrado: update notifications.coach_settings set coach_morning =');
insert into tap (line) select throws_ok($q$update notifications.preferences set reminders = true$q$, '42501', null, 'coach cerrado: update notifications.preferences set reminders = true');
insert into tap (line) select throws_ok($q$select notifications.notify(gen_random_uuid(), 'workouts', 'x', 'x', 'x', '{}', true)$q$, '42501', null, 'coach cerrado: select notifications.notify(gen_random_uuid(), workout');
insert into tap (line) select throws_ok($q$select notifications.queue_reminders()$q$, '42501', null, 'coach cerrado: select notifications.queue_reminders()');
insert into tap (line) select throws_ok($q$select notifications.queue_charge_notices()$q$, '42501', null, 'coach cerrado: select notifications.queue_charge_notices()');
insert into tap (line) select throws_ok($q$select notifications.purge_old()$q$, '42501', null, 'coach cerrado: select notifications.purge_old()');
insert into tap (line) select throws_ok($q$select notifications.wake_worker()$q$, '42501', null, 'coach cerrado: select notifications.wake_worker()');
insert into tap (line) select throws_ok($q$select notifications.claim_deliveries()$q$, '42501', null, 'coach cerrado: select notifications.claim_deliveries()');
insert into tap (line) select throws_ok($q$select notifications.finish_delivery(gen_random_uuid())$q$, '42501', null, 'coach cerrado: select notifications.finish_delivery(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select notifications.tickets_to_check()$q$, '42501', null, 'coach cerrado: select notifications.tickets_to_check()');
insert into tap (line) select throws_ok($q$select notifications.finish_tickets('{}')$q$, '42501', null, 'coach cerrado: select notifications.finish_tickets({})');
insert into tap (line) select throws_ok($q$select notifications.record_email_result(gen_random_uuid(), 'delivered', now())$q$, '42501', null, 'coach cerrado: select notifications.record_email_result(gen_random_uui');
insert into tap (line) select throws_ok($q$select notifications.on_event(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'coach cerrado: select notifications.on_event(gen_random_uuid(), x, n');
insert into tap (line) select throws_ok($q$select notifications.on_coach_role_granted(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'coach cerrado: select notifications.on_coach_role_granted(gen_random_u');
insert into tap (line) select throws_ok($q$select notifications.on_user_deactivated(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'coach cerrado: select notifications.on_user_deactivated(gen_random_uui');
insert into tap (line) select throws_ok($q$select identity.contact(gen_random_uuid())$q$, '42501', null, 'coach cerrado: select identity.contact(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select identity.contact_email(gen_random_uuid(), true)$q$, '42501', null, 'coach cerrado: select identity.contact_email(gen_random_uuid(), true)');
insert into tap (line) select throws_ok($q$select delivery.log_title(gen_random_uuid())$q$, '42501', null, 'coach cerrado: select delivery.log_title(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select scheduling.appointment(gen_random_uuid())$q$, '42501', null, 'coach cerrado: select scheduling.appointment(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select scheduling.upcoming(now())$q$, '42501', null, 'coach cerrado: select scheduling.upcoming(now())');
insert into tap (line) select throws_ok($q$select billing.upcoming_charges(now())$q$, '42501', null, 'coach cerrado: select billing.upcoming_charges(now())');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select 1 from notifications.deliveries$q$, '42501', null, 'admin cerrado: select 1 from notifications.deliveries');
insert into tap (line) select throws_ok($q$select 1 from notifications.push_tokens$q$, '42501', null, 'admin cerrado: select 1 from notifications.push_tokens');
insert into tap (line) select throws_ok($q$select 1 from notifications.push_tickets$q$, '42501', null, 'admin cerrado: select 1 from notifications.push_tickets');
insert into tap (line) select throws_ok($q$select 1 from notifications.inbox$q$, '42501', null, 'admin cerrado: select 1 from notifications.inbox');
insert into tap (line) select throws_ok($q$insert into notifications.notices (user_id) values (gen_random_uuid())$q$, '42501', null, 'admin cerrado: insert into notifications.notices (user_id) values (gen');
insert into tap (line) select throws_ok($q$update notifications.notices set read_at = null$q$, '42501', null, 'admin cerrado: update notifications.notices set read_at = null');
insert into tap (line) select throws_ok($q$delete from notifications.charge_notices$q$, '42501', null, 'admin cerrado: delete from notifications.charge_notices');
insert into tap (line) select throws_ok($q$update notifications.coach_settings set coach_morning = true$q$, '42501', null, 'admin cerrado: update notifications.coach_settings set coach_morning =');
insert into tap (line) select throws_ok($q$update notifications.preferences set reminders = true$q$, '42501', null, 'admin cerrado: update notifications.preferences set reminders = true');
insert into tap (line) select throws_ok($q$select notifications.notify(gen_random_uuid(), 'workouts', 'x', 'x', 'x', '{}', true)$q$, '42501', null, 'admin cerrado: select notifications.notify(gen_random_uuid(), workout');
insert into tap (line) select throws_ok($q$select notifications.queue_reminders()$q$, '42501', null, 'admin cerrado: select notifications.queue_reminders()');
insert into tap (line) select throws_ok($q$select notifications.queue_charge_notices()$q$, '42501', null, 'admin cerrado: select notifications.queue_charge_notices()');
insert into tap (line) select throws_ok($q$select notifications.purge_old()$q$, '42501', null, 'admin cerrado: select notifications.purge_old()');
insert into tap (line) select throws_ok($q$select notifications.wake_worker()$q$, '42501', null, 'admin cerrado: select notifications.wake_worker()');
insert into tap (line) select throws_ok($q$select notifications.claim_deliveries()$q$, '42501', null, 'admin cerrado: select notifications.claim_deliveries()');
insert into tap (line) select throws_ok($q$select notifications.finish_delivery(gen_random_uuid())$q$, '42501', null, 'admin cerrado: select notifications.finish_delivery(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select notifications.tickets_to_check()$q$, '42501', null, 'admin cerrado: select notifications.tickets_to_check()');
insert into tap (line) select throws_ok($q$select notifications.finish_tickets('{}')$q$, '42501', null, 'admin cerrado: select notifications.finish_tickets({})');
insert into tap (line) select throws_ok($q$select notifications.record_email_result(gen_random_uuid(), 'delivered', now())$q$, '42501', null, 'admin cerrado: select notifications.record_email_result(gen_random_uui');
insert into tap (line) select throws_ok($q$select notifications.on_event(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'admin cerrado: select notifications.on_event(gen_random_uuid(), x, n');
insert into tap (line) select throws_ok($q$select notifications.on_coach_role_granted(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'admin cerrado: select notifications.on_coach_role_granted(gen_random_u');
insert into tap (line) select throws_ok($q$select notifications.on_user_deactivated(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'admin cerrado: select notifications.on_user_deactivated(gen_random_uui');
insert into tap (line) select throws_ok($q$select identity.contact(gen_random_uuid())$q$, '42501', null, 'admin cerrado: select identity.contact(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select identity.contact_email(gen_random_uuid(), true)$q$, '42501', null, 'admin cerrado: select identity.contact_email(gen_random_uuid(), true)');
insert into tap (line) select throws_ok($q$select delivery.log_title(gen_random_uuid())$q$, '42501', null, 'admin cerrado: select delivery.log_title(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select scheduling.appointment(gen_random_uuid())$q$, '42501', null, 'admin cerrado: select scheduling.appointment(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select scheduling.upcoming(now())$q$, '42501', null, 'admin cerrado: select scheduling.upcoming(now())');
insert into tap (line) select throws_ok($q$select billing.upcoming_charges(now())$q$, '42501', null, 'admin cerrado: select billing.upcoming_charges(now())');

select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select 1 from notifications.deliveries$q$, '42501', null, 'anon: select 1 from notifications.deliveries');
insert into tap (line) select throws_ok($q$select 1 from notifications.push_tokens$q$, '42501', null, 'anon: select 1 from notifications.push_tokens');
insert into tap (line) select throws_ok($q$select 1 from notifications.push_tickets$q$, '42501', null, 'anon: select 1 from notifications.push_tickets');
insert into tap (line) select throws_ok($q$select 1 from notifications.inbox$q$, '42501', null, 'anon: select 1 from notifications.inbox');
insert into tap (line) select throws_ok($q$insert into notifications.notices (user_id) values (gen_random_uuid())$q$, '42501', null, 'anon: insert into notifications.notices (user_id) values (gen');
insert into tap (line) select throws_ok($q$update notifications.notices set read_at = null$q$, '42501', null, 'anon: update notifications.notices set read_at = null');
insert into tap (line) select throws_ok($q$delete from notifications.charge_notices$q$, '42501', null, 'anon: delete from notifications.charge_notices');
insert into tap (line) select throws_ok($q$update notifications.coach_settings set coach_morning = true$q$, '42501', null, 'anon: update notifications.coach_settings set coach_morning =');
insert into tap (line) select throws_ok($q$update notifications.preferences set reminders = true$q$, '42501', null, 'anon: update notifications.preferences set reminders = true');
insert into tap (line) select throws_ok($q$select notifications.notify(gen_random_uuid(), 'workouts', 'x', 'x', 'x', '{}', true)$q$, '42501', null, 'anon: select notifications.notify(gen_random_uuid(), workout');
insert into tap (line) select throws_ok($q$select notifications.queue_reminders()$q$, '42501', null, 'anon: select notifications.queue_reminders()');
insert into tap (line) select throws_ok($q$select notifications.queue_charge_notices()$q$, '42501', null, 'anon: select notifications.queue_charge_notices()');
insert into tap (line) select throws_ok($q$select notifications.purge_old()$q$, '42501', null, 'anon: select notifications.purge_old()');
insert into tap (line) select throws_ok($q$select notifications.wake_worker()$q$, '42501', null, 'anon: select notifications.wake_worker()');
insert into tap (line) select throws_ok($q$select notifications.claim_deliveries()$q$, '42501', null, 'anon: select notifications.claim_deliveries()');
insert into tap (line) select throws_ok($q$select notifications.finish_delivery(gen_random_uuid())$q$, '42501', null, 'anon: select notifications.finish_delivery(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select notifications.tickets_to_check()$q$, '42501', null, 'anon: select notifications.tickets_to_check()');
insert into tap (line) select throws_ok($q$select notifications.finish_tickets('{}')$q$, '42501', null, 'anon: select notifications.finish_tickets({})');
insert into tap (line) select throws_ok($q$select notifications.record_email_result(gen_random_uuid(), 'delivered', now())$q$, '42501', null, 'anon: select notifications.record_email_result(gen_random_uui');
insert into tap (line) select throws_ok($q$select notifications.on_event(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'anon: select notifications.on_event(gen_random_uuid(), x, n');
insert into tap (line) select throws_ok($q$select notifications.on_coach_role_granted(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'anon: select notifications.on_coach_role_granted(gen_random_u');
insert into tap (line) select throws_ok($q$select notifications.on_user_deactivated(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'anon: select notifications.on_user_deactivated(gen_random_uui');
insert into tap (line) select throws_ok($q$select identity.contact(gen_random_uuid())$q$, '42501', null, 'anon: select identity.contact(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select identity.contact_email(gen_random_uuid(), true)$q$, '42501', null, 'anon: select identity.contact_email(gen_random_uuid(), true)');
insert into tap (line) select throws_ok($q$select delivery.log_title(gen_random_uuid())$q$, '42501', null, 'anon: select delivery.log_title(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select scheduling.appointment(gen_random_uuid())$q$, '42501', null, 'anon: select scheduling.appointment(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select scheduling.upcoming(now())$q$, '42501', null, 'anon: select scheduling.upcoming(now())');
insert into tap (line) select throws_ok($q$select billing.upcoming_charges(now())$q$, '42501', null, 'anon: select billing.upcoming_charges(now())');
insert into tap (line) select throws_ok($q$select 1 from notifications.notices$q$, '42501', null, 'anon: select 1 from notifications.notices');
insert into tap (line) select throws_ok($q$select 1 from notifications.charge_notices$q$, '42501', null, 'anon: select 1 from notifications.charge_notices');
insert into tap (line) select throws_ok($q$select notifications.register_push_token('ExponentPushToken[prueba-afondo-1]', 'ios')$q$, '42501', null, 'anon: select notifications.register_push_token(ExponentPushT');
insert into tap (line) select throws_ok($q$select notifications.mark_notices_read()$q$, '42501', null, 'anon: select notifications.mark_notices_read()');
insert into tap (line) select throws_ok($q$select notifications.save_preferences(true, true, true)$q$, '42501', null, 'anon: select notifications.save_preferences(true, true, true)');
insert into tap (line) select throws_ok($q$select notifications.save_coach_settings('{}')$q$, '42501', null, 'anon: select notifications.save_coach_settings({})');

reset role;
set local role service_role;
insert into tap (line) select throws_ok($q$select 1 from notifications.charge_notices$q$, '42501', null, 'service_role: select 1 from notifications.charge_notices');
insert into tap (line) select throws_ok($q$select 1 from notifications.deliveries$q$, '42501', null, 'service_role: select 1 from notifications.deliveries');
insert into tap (line) select throws_ok($q$select identity.contact_email(gen_random_uuid(), true)$q$, '42501', null, 'service_role: select identity.contact_email(gen_random_uuid(), true)');
insert into tap (line) select throws_ok($q$select notifications.queue_reminders()$q$, '42501', null, 'service_role: select notifications.queue_reminders()');
insert into tap (line) select throws_ok($q$select notifications.register_push_token('ExponentPushToken[prueba-afondo-1]', 'ios')$q$, '42501', null, 'service_role: select notifications.register_push_token(ExponentPushT');

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'notifications' and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no ejecuta nada');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'notifications' and c.relkind = 'r' and not c.relrowsecurity), 0, 'toda tabla tiene RLS');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
