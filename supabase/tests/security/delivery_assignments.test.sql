-- Matriz de acceso de la migración 6 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(115);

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
select training.create_workout('10000000-0000-4000-8000-000000000003');

-- asignar
insert into tap (line) select lives_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000001', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 0)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000002', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 1)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000003', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d4', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 1))))$q$, 'asigna tres');
insert into tap (line) select lives_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000001', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 0))))$q$, 'reintento');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 3, 'no se duplica');
insert into tap (line) select is((select count(*)::int from delivery.snapshots), 1, 'comparten una copia');
insert into kv select 's0', (select snapshot_id from delivery.assignments where id = '20000000-0000-4000-8000-000000000001')::text;
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000009', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d5', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 0))))$q$, '42501', null, 'no asigna a atleta de otro coach');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000009', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d6', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 0))))$q$, '42501', null, 'no asigna a un desconocido');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000009', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000002', 'date', ((now() at time zone 'UTC')::date + 0))))$q$, 'P0002', null, 'no asigna rutina de otro coach');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000009', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000003', 'date', ((now() at time zone 'UTC')::date + 0))))$q$, '22023', null, 'no asigna rutina vacía');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000009', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + -3))))$q$, '22023', null, 'fecha pasada');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000009', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 400))))$q$, '22023', null, 'fecha muy lejana');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes('[]')$q$, '22023', null, 'lista vacía');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes('[{"op":"x"}]')$q$, '22023', null, 'cambio inventado');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000010', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000011', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000012', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000013', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000014', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000015', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000016', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2))))$q$, '54000', null, 'séptima rutina del día');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 3, 'todo o nada');
insert into tap (line) select lives_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000010', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000011', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000012', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000017', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000018', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2)), jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000019', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2))))$q$, 'seis en un día');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'move', 'id', '20000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 2))))$q$, '54000', null, 'mover a un día lleno');
insert into tap (line) select lives_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000010'), jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000017'), jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000018'), jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000019')))$q$, 'quita cuatro');
insert into tap (line) select lives_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000010')))$q$, 'reintento de quitar');
insert into tap (line) select is((select count(*)::int from delivery.assignments where id = '20000000-0000-4000-8000-000000000010'), 0, 'la quitada no se ve');

-- ajustar para un atleta
insert into kv select 's1', (select delivery.adjust_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's0')::uuid, jsonb_build_object('title', 'Suave', 'content', format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s"}]}]}', (select v from kv where k = 'e2'))::jsonb)))::text;
insert into tap (line) select is((select title || is_custom from delivery.assignments where id = '20000000-0000-4000-8000-000000000002'), 'Suavetrue', 'ajusta solo esa');
insert into tap (line) select is((select count(*)::int from delivery.assignments where snapshot_id = (select v from kv where k = 's0')::uuid), 4, 'las demás quedan igual');
insert into tap (line) select is((select title from training.workouts where id = '10000000-0000-4000-8000-000000000001'), 'Pierna', 'la plantilla no se toca');
insert into tap (line) select throws_ok($q$select delivery.adjust_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's0')::uuid, '{"title":"x"}')$q$, 'PT409', null, 'otro dispositivo cambió antes');
insert into tap (line) select throws_ok($q$select delivery.adjust_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's1')::uuid, '{"discipline_code":"running"}')$q$, '22023', null, 'cambio no permitido');
insert into tap (line) select throws_ok($q$select delivery.adjust_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's1')::uuid, '{"content":{"schema":1,"blocks":[]}}')$q$, '22023', null, 'ajuste vacío');
insert into tap (line) select throws_ok($q$select delivery.adjust_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's1')::uuid, jsonb_build_object('content', format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s"}]}]}', (select v from kv where k = 'eb'))::jsonb))$q$, '22023', null, 'ajuste con ejercicio de otro coach');
insert into tap (line) select lives_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 2, p_title => 'Cambiada')$q$, 'cambia la plantilla');
insert into tap (line) select is((select data ->> 'title' from delivery.snapshots where id = (select v from kv where k = 's0')::uuid), 'Pierna', 'lo asignado no cambia');

-- quién ve

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 5, 'coach A: asignaciones');
insert into tap (line) select is((select count(*)::int from delivery.snapshots), 2, 'coach A: copias');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 4, 'atleta C: asignaciones');
insert into tap (line) select is((select count(*)::int from delivery.snapshots), 2, 'atleta C: copias');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 1, 'atleta D: asignaciones');
insert into tap (line) select is((select count(*)::int from delivery.snapshots), 1, 'atleta D: copias');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 0, 'coach B: asignaciones');
insert into tap (line) select is((select count(*)::int from delivery.snapshots), 0, 'coach B: copias');

select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 0, 'atleta de B: asignaciones');
insert into tap (line) select is((select count(*)::int from delivery.snapshots), 0, 'atleta de B: copias');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 0, 'desconocido: asignaciones');
insert into tap (line) select is((select count(*)::int from delivery.snapshots), 0, 'desconocido: copias');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 0, 'admin: asignaciones');
insert into tap (line) select is((select count(*)::int from delivery.snapshots), 0, 'admin: copias');

-- escribir lo ajeno

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.adjust_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's1')::uuid, '{"title":"x"}')$q$, '42501', null, 'coach B no ajusta');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000002')))$q$, '42501', null, 'coach B no quita');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'move', 'id', '20000000-0000-4000-8000-000000000002', 'date', ((now() at time zone 'UTC')::date + 3))))$q$, '42501', null, 'coach B no mueve');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.adjust_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's1')::uuid, '{"title":"x"}')$q$, '42501', null, 'el atleta no ajusta');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000002')))$q$, '42501', null, 'el atleta no quita');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'move', 'id', '20000000-0000-4000-8000-000000000002', 'date', ((now() at time zone 'UTC')::date + 3))))$q$, '42501', null, 'el atleta no mueve');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.adjust_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's1')::uuid, '{"title":"x"}')$q$, '42501', null, 'desconocido no ajusta');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000002')))$q$, '42501', null, 'desconocido no quita');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'move', 'id', '20000000-0000-4000-8000-000000000002', 'date', ((now() at time zone 'UTC')::date + 3))))$q$, '42501', null, 'desconocido no mueve');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select delivery.adjust_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's1')::uuid, '{"title":"x"}')$q$, '42501', null, 'admin no ajusta');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000002')))$q$, '42501', null, 'admin no quita');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'move', 'id', '20000000-0000-4000-8000-000000000002', 'date', ((now() at time zone 'UTC')::date + 3))))$q$, '42501', null, 'admin no mueve');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'copy', 'id', '20000000-0000-4000-8000-000000000030', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d5', 'from_assignment_id', '20000000-0000-4000-8000-000000000002', 'date', ((now() at time zone 'UTC')::date + 3))))$q$, 'P0002', null, 'B no copia de A');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'copy', 'id', '20000000-0000-4000-8000-000000000002', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d5', 'from_assignment_id', '20000000-0000-4000-8000-000000000002', 'date', ((now() at time zone 'UTC')::date + 1))))$q$, '22023', null, 'B no toma el id de A');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$insert into delivery.assignments (id) values (gen_random_uuid())$q$, '42501', null, 'cerrado: insert into delivery.assignments (id) values (gen_random_uuid())');
insert into tap (line) select throws_ok($q$update delivery.assignments set title = 'x'$q$, '42501', null, 'cerrado: update delivery.assignments set title = x');
insert into tap (line) select throws_ok($q$delete from delivery.assignments$q$, '42501', null, 'cerrado: delete from delivery.assignments');
insert into tap (line) select throws_ok($q$update delivery.snapshots set data = '{}'$q$, '42501', null, 'cerrado: update delivery.snapshots set data = {}');
insert into tap (line) select throws_ok($q$update delivery.athlete_access set status = 'active'$q$, '42501', null, 'cerrado: update delivery.athlete_access set status = active');
insert into tap (line) select throws_ok($q$update delivery.coaches set coach_user_id = auth.uid()$q$, '42501', null, 'cerrado: update delivery.coaches set coach_user_id = auth.uid()');
insert into tap (line) select throws_ok($q$select 1 from delivery.outbox$q$, '42501', null, 'cerrado: select 1 from delivery.outbox');
insert into tap (line) select throws_ok($q$select 1 from delivery.inbox$q$, '42501', null, 'cerrado: select 1 from delivery.inbox');
insert into tap (line) select throws_ok($q$select delivery.store_snapshot(gen_random_uuid(), '{}')$q$, '42501', null, 'cerrado: select delivery.store_snapshot(gen_random_uuid(), {})');
insert into tap (line) select throws_ok($q$select delivery.check_date(current_date)$q$, '42501', null, 'cerrado: select delivery.check_date(current_date)');
insert into tap (line) select throws_ok($q$select delivery.purge_old()$q$, '42501', null, 'cerrado: select delivery.purge_old()');
insert into tap (line) select throws_ok($q$select delivery.on_relationship_changed(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'cerrado: select delivery.on_relationship_changed(gen_random_uuid(), x, null, {}');
insert into tap (line) select throws_ok($q$select delivery.on_coach_role_granted(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'cerrado: select delivery.on_coach_role_granted(gen_random_uuid(), x, null, {})');
insert into tap (line) select throws_ok($q$select * from training.workout_snapshot(gen_random_uuid(), gen_random_uuid())$q$, '42501', null, 'cerrado: select * from training.workout_snapshot(gen_random_uuid(), gen_random_');
insert into tap (line) select throws_ok($q$select training.custom_snapshot(gen_random_uuid(), '{}', '{}')$q$, '42501', null, 'cerrado: select training.custom_snapshot(gen_random_uuid(), {}, {})');
insert into tap (line) select throws_ok($q$select training.exercises_json('{}')$q$, '42501', null, 'cerrado: select training.exercises_json({})');
insert into tap (line) select throws_ok($q$select training.formats_json('{}')$q$, '42501', null, 'cerrado: select training.formats_json({})');

select tests.act_as_postgres();
insert into tap (line) select throws_ok($q$update delivery.snapshots set data = '{}'$q$, '42501', null, 'ni el servidor cambia una copia');

-- empezar

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.start_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's1')::uuid)$q$, '42501', 'No autorizado', 'no empieza la de otro');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.start_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's1')::uuid)$q$, '42501', 'No autorizado', 'el coach no la empieza');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.start_assignment('20000000-0000-4000-8000-000000000001', (select v from kv where k = 's1')::uuid)$q$, 'PT409', null, 'copia de otra asignación');
insert into tap (line) select lives_ok($q$select delivery.start_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's0')::uuid)$q$, 'empezó sin señal con la copia anterior');
insert into tap (line) select is((select status || (snapshot_id = (select v from kv where k = 's0')::uuid) from delivery.assignments where id = '20000000-0000-4000-8000-000000000002'), 'in_progresstrue', 'vale la que vio');
insert into tap (line) select lives_ok($q$select delivery.start_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's0')::uuid)$q$, 'reintento de empezar');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.adjust_assignment('20000000-0000-4000-8000-000000000002', (select v from kv where k = 's0')::uuid, '{"title":"z"}')$q$, '22023', null, 'empezada no se ajusta');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000002')))$q$, '22023', null, 'empezada no se quita');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'move', 'id', '20000000-0000-4000-8000-000000000002', 'date', ((now() at time zone 'UTC')::date + 4))))$q$, '22023', null, 'empezada no se mueve');

select tests.act_as_postgres();
update delivery.assignments set scheduled_date = current_date - 5 where id = '20000000-0000-4000-8000-000000000001';

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'move', 'id', '20000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 3))))$q$, '22023', null, 'pasada no se mueve');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000001')))$q$, '22023', null, 'pasada no se quita');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select delivery.start_assignment('20000000-0000-4000-8000-000000000001', (select v from kv where k = 's0')::uuid)$q$, 'el atleta la hace otro día');

-- congelado

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'copy', 'id', '20000000-0000-4000-8000-000000000020', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d4', 'from_assignment_id', '20000000-0000-4000-8000-000000000002', 'date', ((now() at time zone 'UTC')::date + 5))))$q$, 'repetir copia la asignación');

select tests.act_as_postgres();
update delivery.athlete_access set status = 'frozen' where athlete_user_id in ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d4');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select (select count(*) from delivery.assignments)::int + (select count(*) from delivery.snapshots)::int), 0, 'congelado no ve ni las que ya empezó');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select (select count(*) from delivery.assignments)::int + (select count(*) from delivery.snapshots)::int), 0, 'congelado no ve las pendientes');
insert into tap (line) select throws_ok($q$select delivery.start_assignment('20000000-0000-4000-8000-000000000003', (select v from kv where k = 's0')::uuid)$q$, '42501', 'No autorizado', 'congelado no empieza');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 6, 'el coach las sigue viendo');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000040', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d4', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 6))))$q$, '42501', null, 'no asigna a congelado');
insert into tap (line) select throws_ok($q$select delivery.adjust_assignment('20000000-0000-4000-8000-000000000003', (select v from kv where k = 's0')::uuid, '{"title":"z"}')$q$, '42501', 'No autorizado', 'no ajusta a congelado');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'move', 'id', '20000000-0000-4000-8000-000000000003', 'date', ((now() at time zone 'UTC')::date + 4))))$q$, '42501', 'No autorizado', 'no mueve a congelado');
insert into tap (line) select lives_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000020')))$q$, 'sí le quita');

select tests.act_as_postgres();
update delivery.athlete_access set status = 'active' where status = 'frozen';

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 4, 'al descongelar reaparecen');

-- fin de la relación
select roster.end_relationship((select id from roster.coaching_relationships where athlete_user_id = '00000000-0000-4000-8000-0000000000d3'));

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
insert into tap (line) select is((select count(*)::int from delivery.assignments where athlete_user_id = '00000000-0000-4000-8000-0000000000d3'), 0, 'se borran todas las de ese atleta');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select (select count(*) from delivery.assignments)::int + (select count(*) from delivery.snapshots)::int), 0, 'ex atleta no ve nada');
insert into tap (line) select throws_ok($q$select delivery.start_assignment('20000000-0000-4000-8000-000000000011', (select v from kv where k = 's0')::uuid)$q$, '42501', 'No autorizado', 'ex atleta no empieza');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.assignments), 1, 'no toca a otros atletas');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c4', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'c4'));

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.assignments where athlete_user_id = '00000000-0000-4000-8000-0000000000d3'), 0, 'si regresa empieza de cero');

-- limpieza, eventos y baja

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '20000000-0000-4000-8000-000000000050', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d3', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', ((now() at time zone 'UTC')::date + 1))));
select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000050')));

select tests.act_as_postgres();
update delivery.assignments set updated_at = now() - interval '31 days';
update delivery.snapshots set last_used_at = now() - interval '31 days';
select delivery.purge_old();
insert into tap (line) select is((select concat_ws(',', (select count(*) from delivery.assignments where tenant_id::text in (select v from kv where k in ('ta', 'tb'))), (select count(*) from delivery.snapshots where tenant_id::text in (select v from kv where k in ('ta', 'tb'))))), '1,1', 'solo queda lo que se usa');
insert into tap (line) select is((select count(*)::int from (select status, attempts from roster.outbox union all select status, attempts from identity.outbox union all select status, attempts from delivery.outbox) x where attempts > 0 and status <> 'done'), 0, 'ningún evento falló');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select lives_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-0000000000d1')$q$, 'admin desactiva a A');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'cancel', 'id', '20000000-0000-4000-8000-000000000003')))$q$, '42501', 'No autorizado', 'desactivado no cambia nada');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
insert into tap (line) select is((select count(*)::int from delivery.assignments where tenant_id::text in (select v from kv where k in ('ta', 'tb'))), 0, 'al desactivar al coach se borran sus asignaciones');

-- anon
select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select 1 from delivery.assignments$q$, '42501', null, 'anon: select 1 from delivery.assignments');
insert into tap (line) select throws_ok($q$select 1 from delivery.snapshots$q$, '42501', null, 'anon: select 1 from delivery.snapshots');
insert into tap (line) select throws_ok($q$select 1 from delivery.athlete_access$q$, '42501', null, 'anon: select 1 from delivery.athlete_access');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes('[]')$q$, '42501', null, 'anon: select delivery.apply_calendar_changes([])');
insert into tap (line) select throws_ok($q$select delivery.start_assignment(gen_random_uuid(), gen_random_uuid())$q$, '42501', null, 'anon: select delivery.start_assignment(gen_random_uuid(), gen_random_uuid())');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('delivery', 'training') and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no ejecuta nada');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'delivery' and c.relkind = 'r' and not c.relrowsecurity), 0, 'toda tabla tiene RLS');
insert into tap (line) select is((select count(*)::int from pg_policies where schemaname = 'delivery' and (cmd <> 'SELECT' or qual = 'true')), 0, 'sin policies de escritura ni abiertas');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
