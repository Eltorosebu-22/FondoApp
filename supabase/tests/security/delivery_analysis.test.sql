-- Matriz de acceso de la migración 8 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(51);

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
insert into tap (line) select is((select (select count(*) from delivery.coaches where tenant_id in (select v::uuid from kv where k in ('ta', 'tb')))::int * 10 + (select count(*) from delivery.athlete_access where tenant_id in (select v::uuid from kv where k in ('ta', 'tb')))::int), 23, 'llegan coaches y atletas');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'eb', (select training.create_exercise('De B', 'legs'))::text;
select training.create_workout('10000000-0000-4000-8000-000000000002');
select training.save_workout('10000000-0000-4000-8000-000000000002', 1, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s"}]}]}', (select v from kv where k = 'eb'))::jsonb);

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'e', (select training.create_exercise('Curl', 'arms'))::text;
insert into kv select 'e2', (select training.create_exercise('Remo', 'back'))::text;
select training.create_workout('10000000-0000-4000-8000-000000000001', 'Pierna');
select training.save_workout('10000000-0000-4000-8000-000000000001', 1, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s"}]}]}', (select v from kv where k = 'e'))::jsonb);

-- preparar: la copia sale de una asignación real
insert into tap (line) select lives_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000001', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 0))))$q$, 'asigna');
insert into kv select 's0', (select snapshot_id from delivery.assignments where id = '20000000-0000-4000-8000-000000000001')::text;

select tests.act_as_postgres();
delete from delivery.assignments;

-- números
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000101', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-28), 'completed');
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, assignment_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, rpe, items_total, payload_hash) select gen_random_uuid(), '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'ta')::uuid, '20000000-0000-4000-8000-000000000101', true, 'x', x, x, x, 3600, 'sets', 8, 1, 'h' from (select ((date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-28))::timestamp) at time zone 'America/Mexico_City' as x) y;
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000102', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-22), 'completed');
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, assignment_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, rpe, items_total, payload_hash) select gen_random_uuid(), '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'ta')::uuid, '20000000-0000-4000-8000-000000000102', true, 'x', x, x, x, 3600, 'sets', 6, 1, 'h' from (select ((date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-13))::timestamp) at time zone 'America/Mexico_City' as x) y;
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000103', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-21), 'scheduled');
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000104', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d4', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-1), 'scheduled');
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000105', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-29), 'completed');
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, assignment_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, rpe, items_total, payload_hash) select gen_random_uuid(), '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'ta')::uuid, '20000000-0000-4000-8000-000000000105', true, 'x', x, x, x, 3600, 'sets', 1, 1, 'h' from (select ((date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-29))::timestamp) at time zone 'America/Mexico_City' as x) y;
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000106', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-56), 'scheduled');
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000107', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-57), 'scheduled');
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000108', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, date_trunc('week', now() at time zone 'America/Mexico_City')::date + (0), 'scheduled');
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000109', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-3), 'cancelled');
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000110', (select v from kv where k = 'tb')::uuid, '00000000-0000-4000-8000-0000000000d5', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-7), 'completed');
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, assignment_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, rpe, items_total, payload_hash) select gen_random_uuid(), '00000000-0000-4000-8000-0000000000d5', (select v from kv where k = 'tb')::uuid, '20000000-0000-4000-8000-000000000110', true, 'x', x, x, x, 3600, 'sets', 10, 1, 'h' from (select ((date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-7))::timestamp) at time zone 'America/Mexico_City' as x) y;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws(',', r ->> 'assigned', r ->> 'completed', r ->> 'effort') from (select delivery.get_analysis(4) as r) x), '4,2,7.0', 'solo semanas cerradas y sin quitadas');
insert into tap (line) select is((select concat_ws(',', r #>> '{previous,assigned}', r #>> '{previous,completed}') from (select delivery.get_analysis(4) as r) x), '2,1', 'las 4 anteriores');
insert into tap (line) select is((select concat_ws(',', (select string_agg(w ->> 'completed', '-') from jsonb_array_elements(r -> 'weeks') w)) from (select delivery.get_analysis(4) as r) x), '2-0-0-0', 'hecha tarde cuenta en su semana');
insert into tap (line) select is((select concat_ws(',', r ->> 'assigned', jsonb_array_length(r -> 'weeks')) from (select delivery.get_analysis(12) as r) x), '7,12', '12 semanas');
insert into tap (line) select is((select concat_ws(',', jsonb_array_length(r -> 'athletes'), jsonb_array_length(r -> 'workouts')) from (select delivery.get_analysis(4) as r) x), '2,1', 'sus atletas y rutinas');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws(',', r ->> 'assigned', jsonb_array_length(r -> 'athletes')) from (select delivery.get_analysis(4) as r) x), '1,1', 'coach B solo lo suyo');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.get_analysis()$q$, '42501', 'No autorizado', 'atleta sin análisis');
insert into tap (line) select throws_ok($q$select delivery.update_attention_settings(2::smallint, 7::smallint, true, 9::smallint, 2::smallint)$q$, '42501', 'No autorizado', 'atleta no pone límites');
insert into tap (line) select is((select count(*)::int from delivery.attention_settings), 0, 'atleta no ve límites');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.get_analysis()$q$, '42501', 'No autorizado', 'desconocido sin análisis');
insert into tap (line) select throws_ok($q$select delivery.update_attention_settings(2::smallint, 7::smallint, true, 9::smallint, 2::smallint)$q$, '42501', 'No autorizado', 'desconocido no pone límites');
insert into tap (line) select is((select count(*)::int from delivery.attention_settings), 0, 'desconocido no ve límites');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select delivery.get_analysis()$q$, '42501', 'No autorizado', 'admin sin análisis');
insert into tap (line) select throws_ok($q$select delivery.update_attention_settings(2::smallint, 7::smallint, true, 9::smallint, 2::smallint)$q$, '42501', 'No autorizado', 'admin no pone límites');
insert into tap (line) select is((select count(*)::int from delivery.attention_settings), 0, 'admin no ve límites');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.get_analysis(5)$q$, '22023', null, 'periodo 5');
insert into tap (line) select throws_ok($q$select delivery.get_analysis(0)$q$, '22023', null, 'periodo 0');
insert into tap (line) select throws_ok($q$select delivery.get_analysis(null)$q$, '22023', null, 'periodo null');

-- necesita atención

select tests.act_as_postgres();
delete from delivery.workout_logs; delete from delivery.assignments;
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000111', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, (now() at time zone 'America/Mexico_City')::date + (0), 'scheduled');
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000112', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, (now() at time zone 'America/Mexico_City')::date + (-1), 'scheduled');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws(',', (select (select string_agg(z ->> 'type', '+') from jsonb_array_elements(t -> 'attention') z) from jsonb_array_elements(r -> 'athletes') t where t ->> 'athlete_user_id' = '00000000-0000-4000-8000-0000000000d3')) from (select delivery.get_analysis(4) as r) x), '', 'una falta no avisa, y hoy no cuenta');
insert into tap (line) select is((select concat_ws(',', (select (select string_agg(z ->> 'type', '+') from jsonb_array_elements(t -> 'attention') z) from jsonb_array_elements(r -> 'athletes') t where t ->> 'athlete_user_id' = '00000000-0000-4000-8000-0000000000d4')) from (select delivery.get_analysis(4) as r) x), 'no_workouts', 'sin rutinas esta semana');

select tests.act_as_postgres();
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000113', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, (now() at time zone 'America/Mexico_City')::date + (-2), 'scheduled');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws(',', (select (select string_agg(z ->> 'type', '+') from jsonb_array_elements(t -> 'attention') z) from jsonb_array_elements(r -> 'athletes') t where t ->> 'athlete_user_id' = '00000000-0000-4000-8000-0000000000d3')) from (select delivery.get_analysis(4) as r) x), 'missed', 'dos seguidas');

select tests.act_as_postgres();
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000114', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, (now() at time zone 'America/Mexico_City')::date + (-8), 'scheduled');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws(',', (select (select string_agg(z ->> 'type', '+') from jsonb_array_elements(t -> 'attention') z) from jsonb_array_elements(r -> 'athletes') t where t ->> 'athlete_user_id' = '00000000-0000-4000-8000-0000000000d3')) from (select delivery.get_analysis(4) as r) x), 'missed+idle', 'nunca entrenó, desde su primera rutina');

select tests.act_as_postgres();
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000115', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, (now() at time zone 'America/Mexico_City')::date + (-1), 'completed');
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, assignment_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, rpe, items_total, payload_hash) select gen_random_uuid(), '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'ta')::uuid, '20000000-0000-4000-8000-000000000115', true, 'x', x, x, x, 3600, 'sets', 9, 1, 'h' from (select (((now() at time zone 'America/Mexico_City')::date + (-1))::timestamp) at time zone 'America/Mexico_City' as x) y;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws(',', (select (select string_agg(z ->> 'type', '+') from jsonb_array_elements(t -> 'attention') z) from jsonb_array_elements(r -> 'athletes') t where t ->> 'athlete_user_id' = '00000000-0000-4000-8000-0000000000d3')) from (select delivery.get_analysis(4) as r) x), '', 'entrenó: se quita');

select tests.act_as_postgres();
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000116', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, (now() at time zone 'America/Mexico_City')::date + (-2), 'completed');
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, assignment_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, rpe, items_total, payload_hash) select gen_random_uuid(), '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'ta')::uuid, '20000000-0000-4000-8000-000000000116', true, 'x', x, x, x, 3600, 'sets', 10, 1, 'h' from (select (((now() at time zone 'America/Mexico_City')::date + (-2))::timestamp) at time zone 'America/Mexico_City' as x) y;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws(',', (select (select string_agg(z ->> 'type', '+') from jsonb_array_elements(t -> 'attention') z) from jsonb_array_elements(r -> 'athletes') t where t ->> 'athlete_user_id' = '00000000-0000-4000-8000-0000000000d3')) from (select delivery.get_analysis(4) as r) x), 'high_effort', 'esfuerzo alto dos veces');
insert into tap (line) select lives_ok($q$select delivery.update_attention_settings(3::smallint, null, false, null, 2::smallint)$q$, 'cambia sus límites');
insert into tap (line) select is((select concat_ws(',', (select (select string_agg(z ->> 'type', '+') from jsonb_array_elements(t -> 'attention') z) from jsonb_array_elements(r -> 'athletes') t where t ->> 'athlete_user_id' = '00000000-0000-4000-8000-0000000000d3')) from (select delivery.get_analysis(4) as r) x), '', 'apagado no avisa');
insert into tap (line) select is((select concat_ws(',', (select (select string_agg(z ->> 'type', '+') from jsonb_array_elements(t -> 'attention') z) from jsonb_array_elements(r -> 'athletes') t where t ->> 'athlete_user_id' = '00000000-0000-4000-8000-0000000000d4')) from (select delivery.get_analysis(4) as r) x), '', 'sin aviso de rutinas');
insert into tap (line) select is((select count(*)::int from delivery.attention_settings), 1, 've los suyos');
insert into tap (line) select throws_ok($q$select delivery.update_attention_settings(0::smallint, 7::smallint, true, 9::smallint, 2::smallint)$q$, '22023', null, 'límite inválido: 0 faltas');
insert into tap (line) select throws_ok($q$select delivery.update_attention_settings(2::smallint, 1::smallint, true, 9::smallint, 2::smallint)$q$, '22023', null, 'límite inválido: 1 día');
insert into tap (line) select throws_ok($q$select delivery.update_attention_settings(2::smallint, 7::smallint, null, 9::smallint, 2::smallint)$q$, '22023', null, 'límite inválido: aviso nulo');
insert into tap (line) select throws_ok($q$select delivery.update_attention_settings(2::smallint, 7::smallint, true, 11::smallint, 2::smallint)$q$, '22023', null, 'límite inválido: esfuerzo 11');
insert into tap (line) select throws_ok($q$select delivery.update_attention_settings(2::smallint, 7::smallint, true, 9::smallint, null)$q$, '22023', null, 'límite inválido: veces nulo');
insert into tap (line) select throws_ok($q$insert into delivery.attention_settings (tenant_id) values (gen_random_uuid())$q$, '42501', null, 'cerrado: insert into delivery.attention_settings (tenant_id) values (');
insert into tap (line) select throws_ok($q$update delivery.attention_settings set idle_days = 3$q$, '42501', null, 'cerrado: update delivery.attention_settings set idle_days = 3');
insert into tap (line) select throws_ok($q$delete from delivery.attention_settings$q$, '42501', null, 'cerrado: delete from delivery.attention_settings');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.attention_settings), 0, 'B no ve los de A');
insert into tap (line) select is((select concat_ws(',', (select (select string_agg(z ->> 'type', '+') from jsonb_array_elements(t -> 'attention') z) from jsonb_array_elements(r -> 'athletes') t where t ->> 'athlete_user_id' = '00000000-0000-4000-8000-0000000000d5')) from (select delivery.get_analysis(4) as r) x), 'no_workouts', 'los límites de A no tocan a B');

-- congelado, fin y baja

select tests.act_as_postgres();
delete from delivery.workout_logs; delete from delivery.assignments;
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000117', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-7), 'completed');
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, assignment_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, rpe, items_total, payload_hash) select gen_random_uuid(), '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'ta')::uuid, '20000000-0000-4000-8000-000000000117', true, 'x', x, x, x, 3600, 'sets', 5, 1, 'h' from (select ((date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-7))::timestamp) at time zone 'America/Mexico_City' as x) y;
insert into delivery.assignments (id, tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status) values ('20000000-0000-4000-8000-000000000118', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d4', '10000000-0000-4000-8000-000000000001', 1, (select v from kv where k = 's0')::uuid, 'Pierna', 'strength', 60, date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-7), 'completed');
insert into delivery.workout_logs (id, athlete_user_id, tenant_id, assignment_id, shared, title, started_at, completed_at, editable_until, duration_s, tracking, rpe, items_total, payload_hash) select gen_random_uuid(), '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 'ta')::uuid, '20000000-0000-4000-8000-000000000118', true, 'x', x, x, x, 3600, 'sets', 5, 1, 'h' from (select ((date_trunc('week', now() at time zone 'America/Mexico_City')::date + (-7))::timestamp) at time zone 'America/Mexico_City' as x) y;
update delivery.athlete_access set status = 'frozen' where athlete_user_id = '00000000-0000-4000-8000-0000000000d4';

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws(',', r ->> 'assigned', jsonb_array_length(r -> 'athletes')) from (select delivery.get_analysis(4) as r) x), '1,1', 'congelado no cuenta');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select roster.end_relationship((select id from roster.coaching_relationships where athlete_user_id = '00000000-0000-4000-8000-0000000000d3'));

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws(',', r ->> 'assigned', jsonb_array_length(r -> 'athletes')) from (select delivery.get_analysis(4) as r) x), '0,0', 'quien se fue no cuenta');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select lives_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-0000000000d1')$q$, 'admin desactiva a A');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.get_analysis()$q$, '42501', 'No autorizado', 'desactivado sin análisis');
insert into tap (line) select throws_ok($q$select delivery.update_attention_settings(2::smallint, 7::smallint, true, 9::smallint, 2::smallint)$q$, '42501', 'No autorizado', 'desactivado no pone límites');

select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select delivery.get_analysis()$q$, '42501', null, 'anon: select delivery.get_analysis()');
insert into tap (line) select throws_ok($q$select delivery.update_attention_settings(2::smallint, 7::smallint, true, 9::smallint, 2::smallint)$q$, '42501', null, 'anon: select delivery.update_attention_settings(2::smallint, 7::sm');
insert into tap (line) select throws_ok($q$select 1 from delivery.attention_settings$q$, '42501', null, 'anon: select 1 from delivery.attention_settings');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('delivery', 'training') and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no ejecuta nada');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'delivery' and c.relkind = 'r' and not c.relrowsecurity), 0, 'toda tabla tiene RLS');
insert into tap (line) select is((select count(*)::int from pg_policies where schemaname = 'delivery' and (cmd <> 'SELECT' or qual = 'true')), 0, 'sin policies de escritura ni abiertas');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
