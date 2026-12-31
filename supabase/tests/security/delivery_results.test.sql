-- Matriz de acceso de la migración 7 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(126);

select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'ya@example.test', '{"full_name":"UA"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'yb@example.test', '{"full_name":"UB"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'yc@example.test', '{"full_name":"UC"}'),
  ('00000000-0000-4000-8000-0000000000d4', 'yd@example.test', '{"full_name":"UD"}'),
  ('00000000-0000-4000-8000-0000000000d5', 'ye@example.test', '{"full_name":"UE"}'),
  ('00000000-0000-4000-8000-0000000000d6', 'yf@example.test', '{"full_name":"UF"}'),
  ('00000000-0000-4000-8000-0000000000d7', 'yg@example.test', '{"full_name":"UG"}'),
  ('00000000-0000-4000-8000-0000000000d8', 'yh@example.test', '{"full_name":"UH"}'),
  ('00000000-0000-4000-8000-0000000000d9', 'ym@example.test', '{"full_name":"UM"}');
insert into delivery.sensitive_consents (id, athlete_user_id, granted, text_version) select gen_random_uuid(), id, true, 'v1' from auth.users where email like '%@example.test';
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000d9', 'admin');
create temp table kv (k text primary key, v text);
grant all on kv to public;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'ta', (select identity.become_coach())::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'tb', (select identity.become_coach())::text;

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
update roster.entitlements set plan_code = 'starter', max_athletes = 3;
update training.entitlements set plan_code = 'starter', max_workouts = 10;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c1', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'c1'));

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c2', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'c2'));

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'c3', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'c3'));

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
insert into tap (line) select is((select (select count(*) from delivery.coaches where tenant_id::text in (select v from kv))::int * 10 + (select count(*) from delivery.athlete_access where tenant_id::text in (select v from kv))::int), 23, 'llegan coaches y atletas');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'eb', (select training.create_exercise('De B', 'legs'))::text;
select training.create_workout('10000000-0000-4000-8000-000000000002');
select training.save_workout('10000000-0000-4000-8000-000000000002', 1, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s"}]}]}', (select v from kv where k = 'eb'))::jsonb);

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'e', (select training.create_exercise('Curl', 'arms'))::text;
insert into kv select 'e2', (select training.create_exercise('Remo', 'back'))::text;
select training.create_workout('10000000-0000-4000-8000-000000000001', 'Pierna');
select training.save_workout('10000000-0000-4000-8000-000000000001', 1, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s"}]}]}', (select v from kv where k = 'e'))::jsonb);

-- preparar
insert into tap (line) select lives_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000001', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 0)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000002', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 1)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000003', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d4', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 1)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000004', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2))))$q$, 'asigna');
insert into kv select 's0', (select snapshot_id from delivery.assignments where id = '20000000-0000-4000-8000-000000000001')::text;

-- guardar

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 11, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, '22023', null, 'registro inválido: rpe');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0'), 'notes', repeat('x', 1001)), 0)$q$, '22023', null, 'registro inválido: notes');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0'), 'felt', '{"alas":3}'::jsonb), 0)$q$, '22023', null, 'registro inválido: felt');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":-1}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, '22023', null, 'registro inválido: sets');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0'), 'extra', 1), 0)$q$, '22023', null, 'registro inválido: extra');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', 'ayer', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, '22023', null, 'registro inválido: completed_at');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["zz"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, '22023', null, 'ejercicio que no es de la rutina');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', gen_random_uuid()), 0)$q$, 'PT409', null, 'copia inventada');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000003', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, '42501', 'No autorizado', 'no registra la de otro atleta');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, 'guarda');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, 'reintento');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 1, 'no se duplica');
insert into tap (line) select is((select status from delivery.assignments where id = '20000000-0000-4000-8000-000000000001'), 'completed', 'la rutina queda hecha');
insert into tap (line) select is((select title || (items -> 0 ->> 'name') || items_total from delivery.workout_logs), 'PiernaCurl1', 'título y ejercicio de la rutina, no del teléfono');
insert into tap (line) select is((select items::text ~ 'load|sets|notes|video' from delivery.workout_logs), false, 'no guarda lo que pidió el coach');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000002', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, '23505', null, 'una vez por rutina');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 9, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 1)$q$, 'edita');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 5, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 1)$q$, 'PT409', null, 'otro dispositivo cambió antes');

-- quién ve

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 1, 'coach A: registros');
insert into tap (line) select is((select count(*)::int from delivery.set_results), 1, 'coach A: series');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 1, 'el atleta: registros');
insert into tap (line) select is((select count(*)::int from delivery.set_results), 1, 'el atleta: series');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 0, 'otro atleta de A: registros');
insert into tap (line) select is((select count(*)::int from delivery.set_results), 0, 'otro atleta de A: series');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 0, 'coach B: registros');
insert into tap (line) select is((select count(*)::int from delivery.set_results), 0, 'coach B: series');

select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 0, 'atleta de B: registros');
insert into tap (line) select is((select count(*)::int from delivery.set_results), 0, 'atleta de B: series');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 0, 'desconocido: registros');
insert into tap (line) select is((select count(*)::int from delivery.set_results), 0, 'desconocido: series');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 0, 'admin: registros');
insert into tap (line) select is((select count(*)::int from delivery.set_results), 0, 'admin: series');

-- escribir lo ajeno

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 1, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 2)$q$, '22023', null, 'su coach no edita');
insert into tap (line) select throws_ok($q$select delivery.delete_workout_log('30000000-0000-4000-8000-000000000001')$q$, '42501', 'No autorizado', 'su coach no borra');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000009', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000002', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, '42501', 'No autorizado', 'su coach no guarda por él');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 1, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 2)$q$, '22023', null, 'coach B no edita');
insert into tap (line) select throws_ok($q$select delivery.delete_workout_log('30000000-0000-4000-8000-000000000001')$q$, '42501', 'No autorizado', 'coach B no borra');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000009', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000002', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, '42501', 'No autorizado', 'coach B no guarda por él');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 1, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 2)$q$, '22023', null, 'otro atleta no edita');
insert into tap (line) select throws_ok($q$select delivery.delete_workout_log('30000000-0000-4000-8000-000000000001')$q$, '42501', 'No autorizado', 'otro atleta no borra');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000009', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000002', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, '42501', 'No autorizado', 'otro atleta no guarda por él');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 1, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 2)$q$, '22023', null, 'desconocido no edita');
insert into tap (line) select throws_ok($q$select delivery.delete_workout_log('30000000-0000-4000-8000-000000000001')$q$, '42501', 'No autorizado', 'desconocido no borra');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000009', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000002', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, '42501', 'No autorizado', 'desconocido no guarda por él');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 1, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 2)$q$, '22023', null, 'admin no edita');
insert into tap (line) select throws_ok($q$select delivery.delete_workout_log('30000000-0000-4000-8000-000000000001')$q$, '42501', 'No autorizado', 'admin no borra');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000009', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000002', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, '42501', 'No autorizado', 'admin no guarda por él');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$insert into delivery.workout_logs (id) values (gen_random_uuid())$q$, '42501', null, 'cerrado: insert into delivery.workout_logs (id) values (gen_random_uuid())');
insert into tap (line) select throws_ok($q$update delivery.workout_logs set shared = true$q$, '42501', null, 'cerrado: update delivery.workout_logs set shared = true');
insert into tap (line) select throws_ok($q$delete from delivery.workout_logs$q$, '42501', null, 'cerrado: delete from delivery.workout_logs');
insert into tap (line) select throws_ok($q$update delivery.set_results set reps = 1$q$, '42501', null, 'cerrado: update delivery.set_results set reps = 1');
insert into tap (line) select throws_ok($q$delete from delivery.set_results$q$, '42501', null, 'cerrado: delete from delivery.set_results');
insert into tap (line) select throws_ok($q$select 1 from delivery.athlete_maxes$q$, '42501', null, 'cerrado: select 1 from delivery.athlete_maxes');
insert into tap (line) select throws_ok($q$insert into delivery.athlete_maxes (id) values (gen_random_uuid())$q$, '42501', null, 'cerrado: insert into delivery.athlete_maxes (id) values (gen_random_uuid())');
insert into tap (line) select throws_ok($q$select delivery.valid_log('{}')$q$, '42501', null, 'cerrado: select delivery.valid_log({})');
insert into tap (line) select throws_ok($q$select delivery.valid_set_result('{}')$q$, '42501', null, 'cerrado: select delivery.valid_set_result({})');
insert into tap (line) select throws_ok($q$select delivery.valid_score('{}')$q$, '42501', null, 'cerrado: select delivery.valid_score({})');
insert into tap (line) select throws_ok($q$select training.exercise_ref(gen_random_uuid())$q$, '42501', null, 'cerrado: select training.exercise_ref(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select training.valid_felt('{}')$q$, '42501', null, 'cerrado: select training.valid_felt({})');
insert into tap (line) select throws_ok($q$select delivery.on_relationship_changed(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'cerrado: select delivery.on_relationship_changed(gen_random_uuid(), x, null, {}');

-- 7 días
insert into tap (line) select lives_ok($q$select delivery.delete_workout_log('30000000-0000-4000-8000-000000000001')$q$, 'borra');
insert into tap (line) select lives_ok($q$select delivery.delete_workout_log('30000000-0000-4000-8000-000000000001')$q$, 'reintento de borrar');
insert into tap (line) select is((select status || (select count(*) from delivery.set_results) from delivery.assignments where id = '20000000-0000-4000-8000-000000000001'), 'scheduled0', 'vuelve a pendiente y sin series');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, 'la guarda otra vez');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000003', 'title', 'Tel', 'started_at', now() - interval '6 days 23 hours' - interval '1 hour', 'completed_at', now() - interval '6 days 23 hours', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000002', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, 'hecha hace 6 días 23 horas');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000003', 'title', 'Tel', 'started_at', now() - interval '6 days 23 hours' - interval '1 hour', 'completed_at', now() - interval '6 days 23 hours', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 2, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000002', 'snapshot_id', (select v from kv where k = 's0')), 1)$q$, 'todavía se edita');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000004', 'title', 'Tel', 'started_at', now() - interval '7 days 1 hour' - interval '1 hour', 'completed_at', now() - interval '7 days 1 hour', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000004', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, 'hecha hace 7 días 1 hora, sin señal: entra');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000004', 'title', 'Tel', 'started_at', now() - interval '7 days 1 hour' - interval '1 hour', 'completed_at', now() - interval '7 days 1 hour', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 2, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000004', 'snapshot_id', (select v from kv where k = 's0')), 1)$q$, '22023', null, 'ya no se edita');
insert into tap (line) select throws_ok($q$select delivery.delete_workout_log('30000000-0000-4000-8000-000000000004')$q$, '22023', null, 'ya no se borra');

-- 1RM
insert into tap (line) select lives_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000001', (select v from kv where k = 'e')::uuid, 100000)$q$, 'el atleta pone el suyo');
insert into tap (line) select lives_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000001', (select v from kv where k = 'e')::uuid, 100000)$q$, 'reintento');
insert into tap (line) select throws_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000002', (select v from kv where k = 'eb')::uuid, 50000)$q$, 'P0002', null, 'no con ejercicio de otro coach');
insert into tap (line) select throws_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000002', (select v from kv where k = 'e')::uuid, 0000)$q$, '22023', null, 'no en cero');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000002', (select v from kv where k = 'e2')::uuid, 60000, '00000000-0000-4000-8000-0000000000d3')$q$, 'su coach lo pone');
insert into tap (line) select throws_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000003', (select v from kv where k = 'eb')::uuid, 60000, '00000000-0000-4000-8000-0000000000d3')$q$, 'P0002', null, 'ni el coach con ejercicio ajeno');
insert into tap (line) select is((select count(*)::int from delivery.list_athlete_maxes('00000000-0000-4000-8000-0000000000d3')), 2, 'su coach los ve');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000004', (select v from kv where k = 'e')::uuid, 50000, '00000000-0000-4000-8000-0000000000d3')$q$, '42501', 'No autorizado', 'coach B no pone máximos');
insert into tap (line) select throws_ok($q$select * from delivery.list_athlete_maxes('00000000-0000-4000-8000-0000000000d3')$q$, '42501', 'No autorizado', 'coach B no ve máximos');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000004', (select v from kv where k = 'e')::uuid, 50000, '00000000-0000-4000-8000-0000000000d3')$q$, '42501', 'No autorizado', 'otro atleta no pone máximos');
insert into tap (line) select throws_ok($q$select * from delivery.list_athlete_maxes('00000000-0000-4000-8000-0000000000d3')$q$, '42501', 'No autorizado', 'otro atleta no ve máximos');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000004', (select v from kv where k = 'e')::uuid, 50000, '00000000-0000-4000-8000-0000000000d3')$q$, '42501', 'No autorizado', 'desconocido no pone máximos');
insert into tap (line) select throws_ok($q$select * from delivery.list_athlete_maxes('00000000-0000-4000-8000-0000000000d3')$q$, '42501', 'No autorizado', 'desconocido no ve máximos');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000004', (select v from kv where k = 'e')::uuid, 50000, '00000000-0000-4000-8000-0000000000d3')$q$, '42501', 'No autorizado', 'admin no pone máximos');
insert into tap (line) select throws_ok($q$select * from delivery.list_athlete_maxes('00000000-0000-4000-8000-0000000000d3')$q$, '42501', 'No autorizado', 'admin no ve máximos');

-- segundo coach

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'c5', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'c5'));

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.list_athlete_maxes('00000000-0000-4000-8000-0000000000d3')), 2, 'el coach nuevo ve los máximos');
insert into tap (line) select is((select count(*)::int from delivery.list_athlete_maxes('00000000-0000-4000-8000-0000000000d3') where tenant_id is not null), 0, 'no se entera de quién los puso');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 0, 'no ve el historial con A');

-- congelado

select tests.act_as_postgres();
update delivery.athlete_access set status = 'frozen' where athlete_user_id = '00000000-0000-4000-8000-0000000000d4';

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000005', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000003', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, 'lo que hizo sin señal entra');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 1, 've sus registros');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 0, 'pero no la rutina');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000005', (select v from kv where k = 'e')::uuid, 50000, '00000000-0000-4000-8000-0000000000d4')$q$, '42501', 'No autorizado', 'el coach no pone máximos a congelado');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 4, 'el coach ve sus resultados');

-- fin de la relación
select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000020', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 3))));

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select roster.end_relationship((select id from roster.coaching_relationships where athlete_user_id = '00000000-0000-4000-8000-0000000000d3' and tenant_id = (select v from kv where k = 'ta')::uuid and status = 'active'));

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 1, 'A deja de ver los registros');
insert into tap (line) select is((select count(*)::int from delivery.set_results), 1, 'y las series');
insert into tap (line) select throws_ok($q$select * from delivery.list_athlete_maxes('00000000-0000-4000-8000-0000000000d3')$q$, '42501', 'No autorizado', 'A deja de ver los máximos');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.list_athlete_maxes('00000000-0000-4000-8000-0000000000d3')), 2, 'B los sigue viendo');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select roster.end_relationship((select id from roster.coaching_relationships where athlete_user_id = '00000000-0000-4000-8000-0000000000d3' and tenant_id = (select v from kv where k = 'tb')::uuid and status = 'active'));

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select * from delivery.list_athlete_maxes('00000000-0000-4000-8000-0000000000d3')$q$, '42501', 'No autorizado', 'B también deja de verlos');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws(',', (select count(*)::int from delivery.workout_logs), (select count(*)::int from delivery.set_results), (select count(*) from delivery.list_athlete_maxes()), (select count(*) from delivery.assignments))), '3,3,2,0', 'sin coach conserva lo anotado, sin rutinas');
insert into tap (line) select throws_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000006', (select v from kv where k = 'e')::uuid, 105000)$q$, '42501', 'Podrás anotar cuando entrenes con un coach', 'sin coach no pone máximos');

select tests.act_as_postgres();
update delivery.athlete_access set updated_at = now() - interval '10 minutes' where status = 'ended';

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000006', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000020', 'snapshot_id', (select v from kv where k = 's0'), 'items', '[{"key":"i1","name":"Curl"}]'::jsonb), 0)$q$, '42501', 'Podrás anotar cuando entrenes con un coach', 'sin coach no anota lo de después');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000006', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'items', '[{"key":"i1","name":"Curl"}]'::jsonb), 0)$q$, '42501', 'Podrás anotar cuando entrenes con un coach', 'ni sin asignación');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000006', 'title', 'Tel', 'started_at', now() - interval '20 minutes' - interval '1 hour', 'completed_at', now() - interval '20 minutes', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000020', 'snapshot_id', (select v from kv where k = 's0'), 'items', '[{"key":"i1","name":"Curl"}]'::jsonb), 0)$q$, 'lo de antes, sin señal, sí entra');
insert into tap (line) select is((select shared::text || (tenant_id is null) from delivery.workout_logs where id = '30000000-0000-4000-8000-000000000006'), 'falsetrue', 'y es solo suyo');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 7, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000001', 'snapshot_id', (select v from kv where k = 's0'), 'items', '[{"key":"i1","name":"Curl"}]'::jsonb), 1)$q$, 'corrige lo reciente');
insert into tap (line) select lives_ok($q$select delivery.delete_workout_log('30000000-0000-4000-8000-000000000006')$q$, 'borra lo reciente');

-- regresa

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c6', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'c6'));

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 1, 'A no recupera el historial');
insert into tap (line) select is((select count(*)::int from delivery.list_athlete_maxes('00000000-0000-4000-8000-0000000000d3')), 2, 'pero ve sus máximos');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000006', (select v from kv where k = 'e')::uuid, 105000)$q$, 'con coach vuelve a anotar');

-- eventos, baja y anon

select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from (select status, attempts from roster.outbox union all select status, attempts from identity.outbox union all select status, attempts from delivery.outbox) x where attempts > 0 and status <> 'done'), 0, 'ningún evento falló');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select lives_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-0000000000d4')$q$, 'admin desactiva a D');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000008', 'title', 'Tel', 'started_at', now() - interval '0' - interval '1 hour', 'completed_at', now() - interval '0', 'duration_s', 3480, 'tracking', 'sets', 'rpe', 8, 'completed_items', '["i1"]'::jsonb, 'sets', '[{"item_key":"i1","set_no":1,"reps":5,"load_g":100000}]'::jsonb, 'assignment_id', '20000000-0000-4000-8000-000000000003', 'snapshot_id', (select v from kv where k = 's0')), 0)$q$, '42501', 'No autorizado', 'desactivado no guarda');
insert into tap (line) select throws_ok($q$select delivery.delete_workout_log('30000000-0000-4000-8000-000000000005')$q$, '42501', 'No autorizado', 'desactivado no borra');
insert into tap (line) select throws_ok($q$select delivery.record_max('40000000-0000-4000-8000-000000000008', (select v from kv where k = 'e')::uuid, 50000)$q$, '42501', 'No autorizado', 'desactivado no pone máximos');
insert into tap (line) select throws_ok($q$select * from delivery.list_athlete_maxes()$q$, '42501', 'No autorizado', 'desactivado no lista');

select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select 1 from delivery.workout_logs$q$, '42501', null, 'anon: select 1 from delivery.workout_logs');
insert into tap (line) select throws_ok($q$select 1 from delivery.set_results$q$, '42501', null, 'anon: select 1 from delivery.set_results');
insert into tap (line) select throws_ok($q$select 1 from delivery.athlete_maxes$q$, '42501', null, 'anon: select 1 from delivery.athlete_maxes');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log('{}')$q$, '42501', null, 'anon: select delivery.save_workout_log({})');
insert into tap (line) select throws_ok($q$select delivery.delete_workout_log(gen_random_uuid())$q$, '42501', null, 'anon: select delivery.delete_workout_log(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select delivery.record_max(gen_random_uuid(), gen_random_uuid(), 1)$q$, '42501', null, 'anon: select delivery.record_max(gen_random_uuid(), gen_random_uuid(), 1)');
insert into tap (line) select throws_ok($q$select * from delivery.list_athlete_maxes()$q$, '42501', null, 'anon: select * from delivery.list_athlete_maxes()');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('delivery', 'training') and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no ejecuta nada');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'delivery' and c.relkind = 'r' and not c.relrowsecurity), 0, 'toda tabla tiene RLS');
insert into tap (line) select is((select count(*)::int from pg_policies where schemaname = 'delivery' and (cmd <> 'SELECT' or qual = 'true')), 0, 'sin policies de escritura ni abiertas');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
