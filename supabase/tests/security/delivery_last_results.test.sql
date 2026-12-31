-- Matriz de acceso de la migración 21 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(23);

select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-4000-8000-0000000000f1', 'tf1@example.test', '{"full_name":"F1"}'), ('00000000-0000-4000-8000-0000000000f2', 'tf2@example.test', '{"full_name":"F2"}'), ('00000000-0000-4000-8000-0000000000f3', 'tf3@example.test', '{"full_name":"F3"}'), ('00000000-0000-4000-8000-0000000000f4', 'tf4@example.test', '{"full_name":"F4"}'), ('00000000-0000-4000-8000-0000000000f5', 'tf5@example.test', '{"full_name":"F5"}'), ('00000000-0000-4000-8000-0000000000f6', 'tf6@example.test', '{"full_name":"F6"}'), ('00000000-0000-4000-8000-0000000000f9', 'tf9@example.test', '{"full_name":"F9"}');
insert into delivery.sensitive_consents (id, athlete_user_id, granted, text_version) select gen_random_uuid(), id, true, 'v1' from auth.users where email like '%@example.test';
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000f9', 'admin');
create temp table kv (k text primary key, v text);
grant all on kv to public;
select tests.act_as('00000000-0000-4000-8000-0000000000f1', '{"aal":"aal1"}');
insert into kv select 'ta', (select identity.become_coach())::text;
select tests.act_as('00000000-0000-4000-8000-0000000000f2', '{"aal":"aal1"}');
insert into kv select 'tb', (select identity.become_coach())::text;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
insert into delivery.athlete_access (tenant_id, athlete_user_id, status, version) values ((select v::uuid from kv where k = 'ta'), '00000000-0000-4000-8000-0000000000f3', 'active', 1), ((select v::uuid from kv where k = 'ta'), '00000000-0000-4000-8000-0000000000f4', 'frozen', 1), ((select v::uuid from kv where k = 'ta'), '00000000-0000-4000-8000-0000000000f5', 'ended', 1), ((select v::uuid from kv where k = 'tb'), '00000000-0000-4000-8000-0000000000f6', 'active', 1);
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, items_total, items, payload_hash) values ('74000003-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000f3', (select v::uuid from kv where k = 'ta'), true, 'R', now() - interval '40 days 1 hour', now() - interval '40 days', now(), 60, 'sets', 1, '[{"key":"i0","name":"E","exercise_id":"73000001-0000-4000-8000-000000000001"}]', 'x');
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000003-0000-4000-8000-000000000001', 'i0', 1, '00000000-0000-4000-8000-0000000000f3', '73000001-0000-4000-8000-000000000001', now() - interval '40 days', 5, 80000);
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000003-0000-4000-8000-000000000001', 'i0', 2, '00000000-0000-4000-8000-0000000000f3', '73000001-0000-4000-8000-000000000001', now() - interval '40 days', 5, 80000);
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, items_total, items, payload_hash) values ('74000003-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000f3', (select v::uuid from kv where k = 'ta'), true, 'R', now() - interval '30 days 1 hour', now() - interval '30 days', now(), 60, 'sets', 1, '[{"key":"i0","name":"E","exercise_id":"73000001-0000-4000-8000-000000000001"}]', 'x');
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000003-0000-4000-8000-000000000002', 'i0', 1, '00000000-0000-4000-8000-0000000000f3', '73000001-0000-4000-8000-000000000001', now() - interval '30 days', 5, 85000);
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000003-0000-4000-8000-000000000002', 'i0', 2, '00000000-0000-4000-8000-0000000000f3', '73000001-0000-4000-8000-000000000001', now() - interval '30 days', 5, 85000);
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, items_total, items, payload_hash) values ('74000003-0000-4000-8000-000000000003', '00000000-0000-4000-8000-0000000000f3', (select v::uuid from kv where k = 'ta'), true, 'R', now() - interval '20 days 1 hour', now() - interval '20 days', now(), 60, 'sets', 1, '[{"key":"i0","name":"E","exercise_id":"73000001-0000-4000-8000-000000000001"}]', 'x');
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000003-0000-4000-8000-000000000003', 'i0', 1, '00000000-0000-4000-8000-0000000000f3', '73000001-0000-4000-8000-000000000001', now() - interval '20 days', 5, 90000);
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000003-0000-4000-8000-000000000003', 'i0', 2, '00000000-0000-4000-8000-0000000000f3', '73000001-0000-4000-8000-000000000001', now() - interval '20 days', 5, 90000);
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, items_total, items, payload_hash) values ('74000003-0000-4000-8000-000000000004', '00000000-0000-4000-8000-0000000000f3', (select v::uuid from kv where k = 'ta'), true, 'R', now() - interval '10 days 1 hour', now() - interval '10 days', now(), 60, 'sets', 1, '[{"key":"i0","name":"E","exercise_id":"73000001-0000-4000-8000-000000000001"}]', 'x');
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000003-0000-4000-8000-000000000004', 'i0', 1, '00000000-0000-4000-8000-0000000000f3', '73000001-0000-4000-8000-000000000001', now() - interval '10 days', 5, 97500);
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000003-0000-4000-8000-000000000004', 'i0', 2, '00000000-0000-4000-8000-0000000000f3', '73000001-0000-4000-8000-000000000001', now() - interval '10 days', 5, 97500);
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, items_total, items, payload_hash) values ('74000003-0000-4000-8000-000000000005', '00000000-0000-4000-8000-0000000000f3', (select v::uuid from kv where k = 'ta'), true, 'R', now() - interval '5 days 1 hour', now() - interval '5 days', now(), 60, 'guided', 1, '[{"key":"i0","name":"E","exercise_id":"73000002-0000-4000-8000-000000000001"}]', 'x');
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, items_total, items, payload_hash) values ('74000003-0000-4000-8000-000000000006', '00000000-0000-4000-8000-0000000000f3', (select v::uuid from kv where k = 'tb'), true, 'R', now() - interval '1 days 1 hour', now() - interval '1 days', now(), 60, 'sets', 1, '[{"key":"i0","name":"E","exercise_id":"73000001-0000-4000-8000-000000000001"}]', 'x');
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000003-0000-4000-8000-000000000006', 'i0', 1, '00000000-0000-4000-8000-0000000000f3', '73000001-0000-4000-8000-000000000001', now() - interval '1 days', 5, 200000);
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, items_total, items, payload_hash) values ('74000003-0000-4000-8000-000000000007', '00000000-0000-4000-8000-0000000000f3', (select v::uuid from kv where k = 'ta'), false, 'R', now() - interval '2 days 1 hour', now() - interval '2 days', now(), 60, 'sets', 1, '[{"key":"i0","name":"E","exercise_id":"73000001-0000-4000-8000-000000000001"}]', 'x');
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000003-0000-4000-8000-000000000007', 'i0', 1, '00000000-0000-4000-8000-0000000000f3', '73000001-0000-4000-8000-000000000001', now() - interval '2 days', 5, 150000);
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, items_total, items, payload_hash) values ('74000003-0000-4000-8000-000000000008', '00000000-0000-4000-8000-0000000000f3', null, false, 'R', now() - interval '3 days 1 hour', now() - interval '3 days', now(), 60, 'sets', 1, '[{"key":"i0","name":"E","exercise_id":"73000001-0000-4000-8000-000000000001"}]', 'x');
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000003-0000-4000-8000-000000000008', 'i0', 1, '00000000-0000-4000-8000-0000000000f3', '73000001-0000-4000-8000-000000000001', now() - interval '3 days', 5, 170000);
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, items_total, items, payload_hash) values ('74000004-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000f4', (select v::uuid from kv where k = 'ta'), true, 'R', now() - interval '9 days 1 hour', now() - interval '9 days', now(), 60, 'sets', 1, '[{"key":"i0","name":"E","exercise_id":"73000001-0000-4000-8000-000000000001"}]', 'x');
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000004-0000-4000-8000-000000000001', 'i0', 1, '00000000-0000-4000-8000-0000000000f4', '73000001-0000-4000-8000-000000000001', now() - interval '9 days', 3, 60000);
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, items_total, items, payload_hash) values ('74000005-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000f5', (select v::uuid from kv where k = 'ta'), false, 'R', now() - interval '9 days 1 hour', now() - interval '9 days', now(), 60, 'sets', 1, '[{"key":"i0","name":"E","exercise_id":"73000001-0000-4000-8000-000000000001"}]', 'x');
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000005-0000-4000-8000-000000000001', 'i0', 1, '00000000-0000-4000-8000-0000000000f5', '73000001-0000-4000-8000-000000000001', now() - interval '9 days', 3, 60000);
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, items_total, items, payload_hash) values ('74000006-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000f6', (select v::uuid from kv where k = 'tb'), true, 'R', now() - interval '9 days 1 hour', now() - interval '9 days', now(), 60, 'sets', 1, '[{"key":"i0","name":"E","exercise_id":"73000001-0000-4000-8000-000000000001"}]', 'x');
insert into delivery.set_results (log_id, item_key, set_no, athlete_user_id, exercise_id, completed_at, reps, load_g) values ('74000006-0000-4000-8000-000000000001', 'i0', 1, '00000000-0000-4000-8000-0000000000f6', '73000001-0000-4000-8000-000000000001', now() - interval '9 days', 3, 60000);
select tests.act_as('00000000-0000-4000-8000-0000000000f1', '{"aal":"aal1"}');
insert into tap (line) select is((select jsonb_agg(r #> '{sets,0,load_g}') from jsonb_array_elements(delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[])) r where r ->> 'exercise_id' = '73000001-0000-4000-8000-000000000001'), '[97500, 90000, 85000]'::jsonb, 'sus 3 ultimas veces, de la mas nueva a la mas vieja; ni lo de otro coach ni lo que no comparte');
insert into tap (line) select is((select jsonb_array_length(r -> 'sets') from jsonb_array_elements(delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[])) r limit 1), 2, 'con todas sus series');
insert into tap (line) select is((select r -> 'sets' from jsonb_array_elements(delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[])) r where r ->> 'exercise_id' = '73000002-0000-4000-8000-000000000001'), '[]'::jsonb, 'lo que hizo sin anotar sale sin series');
insert into tap (line) select is((select count(*)::int from jsonb_array_elements(delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[])) r where r ->> 'exercise_id' = '73000003-0000-4000-8000-000000000001'), 0, 'lo que no ha hecho no sale');
insert into tap (line) select is((select delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', '{}'::uuid[])), '[]'::jsonb, 'sin ejercicios, vacio');
insert into tap (line) select is((select jsonb_array_length(delivery.get_last_results('00000000-0000-4000-8000-0000000000f4', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[]))), 1, 'coach ve lo de su atleta congelado');
insert into tap (line) select throws_ok($q$select delivery.get_last_results('00000000-0000-4000-8000-0000000000f5', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[])$q$, '42501', null, 'ya no lo de quien termino con ella');
insert into tap (line) select throws_ok($q$select delivery.get_last_results('00000000-0000-4000-8000-0000000000f6', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[])$q$, '42501', null, 'ni lo de un atleta ajeno');
insert into tap (line) select throws_ok($q$select delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', null)$q$, '22023', null, 'sin lista');
insert into tap (line) select throws_ok($q$select delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', array(select gen_random_uuid() from generate_series(1, 801)))$q$, '22023', null, 'lista enorme');
select tests.act_as('00000000-0000-4000-8000-0000000000f2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[])$q$, '42501', null, 'otro coach no ve lo del atleta');
insert into tap (line) select is((select jsonb_array_length(delivery.get_last_results('00000000-0000-4000-8000-0000000000f6', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[]))), 1, 'solo lo de los suyos');
select tests.act_as('00000000-0000-4000-8000-0000000000f3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[])$q$, '42501', null, 'el atleta no la usa');
select tests.act_as('00000000-0000-4000-8000-0000000000f4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[])$q$, '42501', null, 'atleta congelado tampoco');
select tests.act_as('00000000-0000-4000-8000-0000000000f9', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[])$q$, '42501', null, 'admin tampoco');
select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[])$q$, '42501', null, 'sin sesion no llama');
select tests.act_as_postgres();
update identity.profiles set status = 'deactivated' where user_id = '00000000-0000-4000-8000-0000000000f1';
select tests.act_as('00000000-0000-4000-8000-0000000000f1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.get_last_results('00000000-0000-4000-8000-0000000000f3', array['73000001-0000-4000-8000-000000000001','73000002-0000-4000-8000-000000000001','73000003-0000-4000-8000-000000000001']::uuid[])$q$, '42501', null, 'coach desactivado no ve');
select tests.act_as_postgres();
insert into tap (line) select is((select training.valid_item('{"key":"i1","type":"cardio","pace_ms_per_km":250000,"pace_unit":"500m"}')), true, 'ritmo por 500 m');
insert into tap (line) select is((select training.valid_item('{"key":"i1","type":"cardio","pace_ms_per_km":298258,"pace_unit":"mi"}')), true, 'ritmo por milla');
insert into tap (line) select is((select training.valid_item('{"key":"i1","type":"cardio","pace_ms_per_km":250000}')), true, 'sin unidad es por km');
insert into tap (line) select is((select training.valid_item('{"key":"i1","type":"cardio","pace_ms_per_km":250000,"pace_unit":"yarda"}')), false, 'unidad inventada');
insert into tap (line) select is((select training.valid_item('{"key":"i1","type":"cardio","pace_unit":"mi"}')), false, 'unidad sin ritmo');
insert into tap (line) select is((select training.valid_item('{"key":"i1","type":"cardio","pace_effort":"easy","pace_unit":"mi"}')), false, 'unidad con ritmo suave');

insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
