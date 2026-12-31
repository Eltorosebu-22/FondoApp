-- Mensualidades: migración 26 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(133);

select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000e1', 'fa@example.test', '{"full_name":"fa"}'),
  ('00000000-0000-4000-8000-0000000000e2', 'fb@example.test', '{"full_name":"fb"}'),
  ('00000000-0000-4000-8000-0000000000e3', 'fm@example.test', '{"full_name":"fm"}'),
  ('00000000-0000-4000-8000-0000000000e4', 'fd@example.test', '{"full_name":"fd"}'),
  ('00000000-0000-4000-8000-0000000000e5', 'ff@example.test', '{"full_name":"ff"}'),
  ('00000000-0000-4000-8000-0000000000e6', 'fx@example.test', '{"full_name":"fx"}'),
  ('00000000-0000-4000-8000-0000000000e7', 'fn@example.test', '{"full_name":"fn"}');
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000e7', 'admin');
create temp table kv (k text primary key, v text);
grant all on kv to public;

select tests.act_as('00000000-0000-4000-8000-0000000000e1');
insert into kv select 'ta', identity.become_coach()::text;

select tests.act_as('00000000-0000-4000-8000-0000000000e2');
insert into kv select 'tb', identity.become_coach()::text;

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
update roster.entitlements set plan_code = 'starter', max_athletes = 5;

select tests.act_as('00000000-0000-4000-8000-0000000000e1');
insert into kv select 'ce3', code from roster.create_invite_code('x');

select tests.act_as('00000000-0000-4000-8000-0000000000e3');
select roster.join_with_invite_code((select v from kv where k = 'ce3'));

select tests.act_as('00000000-0000-4000-8000-0000000000e1');
insert into kv select 'ce4', code from roster.create_invite_code('x');

select tests.act_as('00000000-0000-4000-8000-0000000000e4');
select roster.join_with_invite_code((select v from kv where k = 'ce4'));

select tests.act_as('00000000-0000-4000-8000-0000000000e1');
insert into kv select 'ce5', code from roster.create_invite_code('x');

select tests.act_as('00000000-0000-4000-8000-0000000000e5');
select roster.join_with_invite_code((select v from kv where k = 'ce5'));

select tests.act_as('00000000-0000-4000-8000-0000000000e2');
insert into kv select 'ce6', code from roster.create_invite_code('x');

select tests.act_as('00000000-0000-4000-8000-0000000000e6');
select roster.join_with_invite_code((select v from kv where k = 'ce6'));

-- fechas

select tests.act_as_postgres();
insert into tap (line) select is((select roster.next_due('2027-01-31', 'month', 1, 31, 1))::text, '2027-02-28', '31 de enero más un mes');
insert into tap (line) select is((select roster.next_due('2027-02-28', 'month', 1, 31, 1))::text, '2027-03-31', 'después de febrero vuelve al 31');
insert into tap (line) select is((select roster.next_due('2027-03-31', 'month', 1, 31, 1))::text, '2027-04-30', 'mes de 30 días');
insert into tap (line) select is((select roster.next_due('2028-01-31', 'month', 1, 31, 1))::text, '2028-02-29', 'año bisiesto');
insert into tap (line) select is((select roster.next_due('2026-12-15', 'month', 1, 15, 1))::text, '2027-01-15', 'cambio de año');
insert into tap (line) select is((select roster.next_due('2026-12-15', 'month', 3, 15, 2))::text, '2027-06-15', 'cada 3 meses, dos veces');
insert into tap (line) select is((select roster.next_due('2028-02-29', 'year', 1, 29, 1))::text, '2029-02-28', 'anual desde un 29 de febrero');
insert into tap (line) select is((select roster.next_due('2026-12-20', 'day', 15, 20, 1))::text, '2027-01-04', 'cada 15 días');
insert into tap (line) select is((select roster.next_due('2026-12-20', 'week', 2, 20, 1))::text, '2027-01-03', 'cada 2 semanas');

-- quién puede

select tests.act_as('00000000-0000-4000-8000-0000000000e1');
insert into tap (line) select lives_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e3', 120000, 'month', 1, '2026-01-31', null)$q$, 'coach pone la mensualidad de su atleta');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e6', 120000, 'month', 1, current_date, null)$q$, '42501', null, 'no a la atleta de otro coach');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e2', 120000, 'month', 1, current_date, null)$q$, '42501', null, 'no a quien no es su atleta');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e4', 0, 'month', 1, current_date, null)$q$, '22023', null, 'monto cero');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e4', 100, 'month', 0, current_date, null)$q$, '22023', null, 'cada 0 meses');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e4', 100, 'luna', 1, current_date, null)$q$, '22023', null, 'periodo inventado');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e4', 100, 'month', 1, null, null)$q$, '22023', null, 'sin fecha');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e4', 100, 'class', 1, current_date, null)$q$, '22023', null, 'por clase no lleva fecha');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e4', 100, 'month', 1, '1990-01-01', null)$q$, '22023', null, 'fecha absurda');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e4', null, 'month', 1, current_date, null)$q$, '22023', null, 'sin monto');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e3', 100, 'month', 1, current_date, null)$q$, 'PT409', null, 'ya tenía: no la pisa');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e3', 100, 'month', 1, current_date, 9)$q$, 'PT409', null, 'versión vieja');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-0000000000e3', 120000, current_date, 'cash', 1)$q$, 'coach anota un pago');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-02-28|0|2', 'el vencimiento avanza y cuida el fin de mes');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-0000000000e3', 120000, current_date, 'cash', 1)$q$, 'reintento: no falla');
insert into tap (line) select is((select count(*) from roster.athlete_payments)::text, '1', 'reintento: no lo duplica');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000e3', 120000, current_date, 'cash', 1)$q$, 'PT409', null, 'dos equipos a la vez: el segundo no se anota doble');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000e6', 120000, current_date, 'cash', 1)$q$, '42501', null, 'no anota pagos de la atleta de otro');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000e4', 120000, current_date, 'cash', 1)$q$, 'PT409', null, 'sin mensualidad no se anota');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000e3', 0, current_date, 'cash', 2)$q$, '22023', null, 'pago de cero');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000e3', 100, current_date + 5, 'cash', 2)$q$, '22023', null, 'pago a futuro');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000e3', 100, current_date, 'card', 2)$q$, '22023', null, 'forma inventada');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000e3', 100000000, current_date, 'cash', 2)$q$, '22023', null, 'pago que cubre años');
insert into tap (line) select throws_ok($q$insert into roster.athlete_fees (tenant_id) values (gen_random_uuid())$q$, '42501', null, 'coach no inserta directo en athlete_fees');
insert into tap (line) select throws_ok($q$update roster.athlete_fees set amount_cents = 1$q$, '42501', null, 'coach no edita directo athlete_fees');
insert into tap (line) select throws_ok($q$delete from roster.athlete_fees$q$, '42501', null, 'coach no borra directo athlete_fees');
insert into tap (line) select throws_ok($q$insert into roster.athlete_payments (tenant_id) values (gen_random_uuid())$q$, '42501', null, 'coach no inserta directo en athlete_payments');
insert into tap (line) select throws_ok($q$update roster.athlete_payments set amount_cents = 1$q$, '42501', null, 'coach no edita directo athlete_payments');
insert into tap (line) select throws_ok($q$delete from roster.athlete_payments$q$, '42501', null, 'coach no borra directo athlete_payments');
insert into tap (line) select throws_ok($q$select roster.lock_my_athlete('00000000-0000-4000-8000-0000000000e3')$q$, '42501', null, 'función interna cerrada');
insert into tap (line) select throws_ok($q$select roster.next_due('2026-01-01', 'day', 1, 1, 1)$q$, '42501', null, 'función interna de fechas cerrada');

select tests.act_as('00000000-0000-4000-8000-0000000000e3');
insert into tap (line) select is((select count(*) from roster.athlete_fees)::text, '0', 'no ve mensualidades: atleta, ni los suyos');
insert into tap (line) select is((select count(*) from roster.athlete_payments)::text, '0', 'no ve pagos: atleta, ni los suyos');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e3', 1, 'month', 1, current_date, 2)$q$, '42501', null, 'no la cambia: atleta, ni los suyos');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000e3', 120000, current_date, 'cash', 2)$q$, '42501', null, 'no anota: atleta, ni los suyos');
insert into tap (line) select throws_ok($q$select roster.void_athlete_payment('00000000-0000-4000-9000-000000000001')$q$, '42501', null, 'no anula: atleta, ni los suyos');
insert into tap (line) select throws_ok($q$select roster.remove_athlete_fee('00000000-0000-4000-8000-0000000000e3')$q$, '42501', null, 'no la quita: atleta, ni los suyos');

select tests.act_as('00000000-0000-4000-8000-0000000000e2');
insert into tap (line) select is((select count(*) from roster.athlete_fees)::text, '0', 'no ve mensualidades: otro coach');
insert into tap (line) select is((select count(*) from roster.athlete_payments)::text, '0', 'no ve pagos: otro coach');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e3', 1, 'month', 1, current_date, 2)$q$, '42501', null, 'no la cambia: otro coach');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000e3', 120000, current_date, 'cash', 2)$q$, '42501', null, 'no anota: otro coach');
insert into tap (line) select throws_ok($q$select roster.void_athlete_payment('00000000-0000-4000-9000-000000000001')$q$, '42501', null, 'no anula: otro coach');
insert into tap (line) select throws_ok($q$select roster.remove_athlete_fee('00000000-0000-4000-8000-0000000000e3')$q$, '42501', null, 'no la quita: otro coach');

select tests.act_as('00000000-0000-4000-8000-0000000000e5');
insert into tap (line) select is((select count(*) from roster.athlete_fees)::text, '0', 'no ve mensualidades: otro atleta');
insert into tap (line) select is((select count(*) from roster.athlete_payments)::text, '0', 'no ve pagos: otro atleta');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e3', 1, 'month', 1, current_date, 2)$q$, '42501', null, 'no la cambia: otro atleta');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000e3', 120000, current_date, 'cash', 2)$q$, '42501', null, 'no anota: otro atleta');
insert into tap (line) select throws_ok($q$select roster.void_athlete_payment('00000000-0000-4000-9000-000000000001')$q$, '42501', null, 'no anula: otro atleta');
insert into tap (line) select throws_ok($q$select roster.remove_athlete_fee('00000000-0000-4000-8000-0000000000e3')$q$, '42501', null, 'no la quita: otro atleta');

select tests.act_as('00000000-0000-4000-8000-0000000000e7');
insert into tap (line) select is((select count(*) from roster.athlete_fees)::text, '0', 'no ve mensualidades: admin');
insert into tap (line) select is((select count(*) from roster.athlete_payments)::text, '0', 'no ve pagos: admin');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e3', 1, 'month', 1, current_date, 2)$q$, '42501', null, 'no la cambia: admin');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000e3', 120000, current_date, 'cash', 2)$q$, '42501', null, 'no anota: admin');
insert into tap (line) select throws_ok($q$select roster.void_athlete_payment('00000000-0000-4000-9000-000000000001')$q$, '42501', null, 'no anula: admin');
insert into tap (line) select throws_ok($q$select roster.remove_athlete_fee('00000000-0000-4000-8000-0000000000e3')$q$, '42501', null, 'no la quita: admin');

select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select * from roster.athlete_fees$q$, '42501', null, 'anon no lee mensualidades');
insert into tap (line) select throws_ok($q$select * from roster.athlete_payments$q$, '42501', null, 'anon no lee pagos');
insert into tap (line) select throws_ok($q$select roster.void_athlete_payment('00000000-0000-4000-9000-000000000001')$q$, '42501', null, 'anon no anula');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000e3', 1, current_date, 'cash', 2)$q$, '42501', null, 'anon no anota');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e3', 1, 'month', 1, current_date, 2)$q$, '42501', null, 'anon no cambia');

-- pagos parciales, de más y anular

select tests.act_as('00000000-0000-4000-8000-0000000000e1');
insert into tap (line) select throws_ok($q$select roster.void_athlete_payment('00000000-0000-4000-9000-000000000099')$q$, '42501', null, 'anular uno que no existe');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000004', '00000000-0000-4000-8000-0000000000e3', 60000, current_date, 'cash', 2)$q$, 'paga la mitad');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-02-28|60000|3', 'sigue debiendo el resto');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000005', '00000000-0000-4000-8000-0000000000e3', 60000, current_date, 'cash', 3)$q$, 'paga el resto');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-03-31|0|4', 'completa y vuelve al 31');
insert into tap (line) select is((select roster.void_athlete_payment('00000000-0000-4000-9000-000000000005'))::text, 'true', 'anula el último');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-02-28|60000|5', 'regresa a como estaba');
insert into tap (line) select is((select roster.void_athlete_payment('00000000-0000-4000-9000-000000000004'))::text, 'true', 'anula el anterior, ya es el último');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-02-28|0|6', 'regresa otra vez');
insert into tap (line) select is((select roster.void_athlete_payment('00000000-0000-4000-9000-000000000004'))::text, 'false', 'anular dos veces no hace nada');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-02-28|0|6', 'y no mueve la fecha');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000006', '00000000-0000-4000-8000-0000000000e3', 100000, current_date, 'cash', 6, true)$q$, 'paga menos y cuenta como completo');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-03-31|0|7', 'avanza');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000007', '00000000-0000-4000-8000-0000000000e3', 250000, current_date, 'cash', 7)$q$, 'paga de más');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-05-31|10000|8', 'cubre dos meses y sobra a cuenta');
insert into tap (line) select is((select roster.void_athlete_payment('00000000-0000-4000-9000-000000000006'))::text, 'false', 'anular uno viejo no mueve la fecha');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-05-31|10000|8', 'la fecha sigue igual');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000008', '00000000-0000-4000-8000-0000000000e3', 110000, current_date, 'cash', 8, false, '2026-07-05')$q$, 'el coach mueve la fecha que sigue');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-07-05|0|9', 'queda la que eligió');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000009', '00000000-0000-4000-8000-0000000000e3', 120000, current_date, 'cash', 9)$q$, 'paga otra vez');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-08-05|0|10', 'el día nuevo es el 5');
insert into tap (line) select lives_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e3', 50000, 'month', 1, '2026-08-05', 10)$q$, 'cambia el monto');
insert into tap (line) select is((select roster.void_athlete_payment('00000000-0000-4000-9000-000000000009'))::text, 'true', 'anular después de cambiar el monto');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-07-05|0|12', 'regresa sin romperse');
insert into tap (line) select lives_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e3', 50000, 'month', 1, '2026-09-01', 12)$q$, 'mueve la fecha a mano');
insert into tap (line) select is((select roster.void_athlete_payment('00000000-0000-4000-9000-000000000008'))::text, 'false', 'anular ya no pisa la fecha a mano');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '2026-09-01|0|13', 'se respeta');
insert into tap (line) select is((select count(*) from roster.athlete_payments)::text, '7', 'los anulados se conservan');
insert into tap (line) select lives_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e4', 15000, 'class', 1, null, null)$q$, 'por clase, sin fecha');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000020', '00000000-0000-4000-8000-0000000000e4', 15000, current_date, 'cash', 1)$q$, 'anota una clase');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000021', '00000000-0000-4000-8000-0000000000e4', 30000, current_date, 'cash', 2)$q$, 'anota otra con otro monto');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e4')::text, '0|3', 'por clase no vence');
insert into tap (line) select is((select roster.void_athlete_payment('00000000-0000-4000-9000-000000000021'))::text, 'true', 'anula una clase');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000022', '00000000-0000-4000-8000-0000000000e4', 15000, current_date, 'cash', 4, false, current_date)$q$, '22023', null, 'por clase no lleva próxima fecha');
insert into tap (line) select lives_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e5', 300000, 'once', 1, '2026-12-01', null)$q$, 'pago único');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000030', '00000000-0000-4000-8000-0000000000e5', 100000, current_date, 'cash', 1)$q$, 'da un adelanto');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e5')::text, '2026-12-01|100000|2', 'falta el resto');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000031', '00000000-0000-4000-8000-0000000000e5', 200000, current_date, 'cash', 2)$q$, 'liquida');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e5')::text, '0|3', 'queda pagado, sin fecha');
insert into tap (line) select is((select roster.void_athlete_payment('00000000-0000-4000-9000-000000000031'))::text, 'true', 'anula la liquidación');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e5')::text, '2026-12-01|100000|4', 'vuelve a deber');
insert into tap (line) select lives_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e5', 10000, 'day', 10, '2026-12-01', 4)$q$, 'pasa a cada 10 días');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e5')::text, '2026-12-01|9999|5', 'el adelanto nunca supera el monto');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*) from audit.log where table_name in ('athlete_fees', 'athlete_payments') and (before ? 'amount_cents' or after ? 'amount_cents' or after ? 'credit_cents'))::text, '0', 'la bitácora no guarda montos');
insert into tap (line) select is((select count(*) > 0 from audit.log where table_name = 'athlete_payments' and after ->> 'voided_at' is not null)::text, 'true', 'la bitácora sí guarda lo anulado');
insert into tap (line) select is((select count(*) from roster.outbox where event_type like 'Athlete%' and payload ? 'amount_cents')::text, '0', 'los eventos no llevan montos');

-- congelado, sin plan, desactivado y al terminar
update roster.coaching_relationships set status = 'frozen' where athlete_user_id = '00000000-0000-4000-8000-0000000000e4';

select tests.act_as('00000000-0000-4000-8000-0000000000e1');
insert into tap (line) select lives_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000023', '00000000-0000-4000-8000-0000000000e4', 15000, current_date, 'cash', 4)$q$, 'de un congelado sí se anota');

select tests.act_as_postgres();
update roster.entitlements set plan_code = 'none';

select tests.act_as('00000000-0000-4000-8000-0000000000e1');
insert into tap (line) select is((select count(*) from roster.athlete_fees)::text, '3', 'sin plan las ve');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000024', '00000000-0000-4000-8000-0000000000e4', 15000, current_date, 'cash', 5)$q$, 'PT402', null, 'sin plan no anota');
insert into tap (line) select throws_ok($q$select roster.void_athlete_payment('00000000-0000-4000-9000-000000000023')$q$, 'PT402', null, 'sin plan no anula');
insert into tap (line) select throws_ok($q$select roster.set_athlete_fee('00000000-0000-4000-8000-0000000000e4', 1, 'class', 1, null, 5)$q$, 'PT402', null, 'sin plan no cambia');
insert into tap (line) select throws_ok($q$select roster.remove_athlete_fee('00000000-0000-4000-8000-0000000000e4')$q$, 'PT402', null, 'sin plan no quita');

select tests.act_as_postgres();
update roster.entitlements set plan_code = 'starter';

select tests.act_as('00000000-0000-4000-8000-0000000000e1');
insert into tap (line) select lives_ok($q$select roster.remove_athlete_fee('00000000-0000-4000-8000-0000000000e5')$q$, 'deja de llevarle mensualidad');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e5')::text, null, 'ya no tiene');
insert into tap (line) select is((select count(*) from roster.athlete_payments where athlete_user_id = '00000000-0000-4000-8000-0000000000e5')::text, '2', 'sus pagos se quedan');
insert into tap (line) select is((select roster.void_athlete_payment('00000000-0000-4000-9000-000000000030'))::text, 'false', 'se puede anular un pago sin mensualidad');

select tests.act_as_postgres();
insert into kv select 'rel', id::text from roster.coaching_relationships where athlete_user_id = '00000000-0000-4000-8000-0000000000e3';

select tests.act_as('00000000-0000-4000-8000-0000000000e3');
insert into tap (line) select lives_ok($q$select roster.end_relationship((select v from kv where k = 'rel')::uuid)$q$, 'la atleta termina la relación');

select tests.act_as('00000000-0000-4000-8000-0000000000e1');
insert into tap (line) select is((select concat_ws('|', due_on, credit_cents, version) from roster.athlete_fees where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, null, 'se detienen los vencimientos');
insert into tap (line) select is((select count(*) from roster.athlete_payments where athlete_user_id = '00000000-0000-4000-8000-0000000000e3')::text, '7', 'el coach conserva lo registrado');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000040', '00000000-0000-4000-8000-0000000000e3', 1, current_date, 'cash', 1)$q$, '42501', null, 'ya no anota pagos de quien se fue');
insert into tap (line) select throws_ok($q$select roster.void_athlete_payment('00000000-0000-4000-9000-000000000007')$q$, '42501', null, 'ni anula los suyos');

select tests.act_as_postgres();
update identity.profiles set status = 'deactivated' where user_id = '00000000-0000-4000-8000-0000000000e1';

select tests.act_as('00000000-0000-4000-8000-0000000000e1');
insert into tap (line) select is((select count(*) from roster.athlete_fees)::text, '0', 'coach desactivado no ve mensualidades');
insert into tap (line) select is((select count(*) from roster.athlete_payments)::text, '0', 'coach desactivado no ve pagos');
insert into tap (line) select throws_ok($q$select roster.record_athlete_payment('00000000-0000-4000-9000-000000000041', '00000000-0000-4000-8000-0000000000e4', 15000, current_date, 'cash', 5)$q$, '42501', null, 'coach desactivado no anota');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
