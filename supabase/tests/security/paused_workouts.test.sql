-- Matriz de acceso de la migración 25 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(14);

select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-4000-8000-0000000000e1', 'pe0@example.test', '{"full_name":"P0"}'), ('00000000-0000-4000-8000-0000000000e2', 'pe1@example.test', '{"full_name":"P1"}'), ('00000000-0000-4000-8000-0000000000e3', 'pe2@example.test', '{"full_name":"P2"}'), ('00000000-0000-4000-8000-0000000000e4', 'pe3@example.test', '{"full_name":"P3"}'), ('00000000-0000-4000-8000-0000000000e5', 'pe4@example.test', '{"full_name":"P4"}'), ('00000000-0000-4000-8000-0000000000e6', 'pe5@example.test', '{"full_name":"P5"}'), ('00000000-0000-4000-8000-0000000000e7', 'pe6@example.test', '{"full_name":"P6"}'), ('00000000-0000-4000-8000-0000000000e8', 'pe7@example.test', '{"full_name":"P7"}');
create temp table kv (k text primary key, v text);
grant all on kv to public;
insert into kv values ('hoy', (now() at time zone 'UTC')::date::text), ('mon', (date_trunc('week', now() at time zone 'UTC')::date + 7)::text);
select tests.act_as('00000000-0000-4000-8000-0000000000e1', '{"aal":"aal1"}');
insert into kv select 'ta', (select identity.become_coach())::text;
select tests.act_as('00000000-0000-4000-8000-0000000000e2', '{"aal":"aal1"}');
insert into kv select 'tb', (select identity.become_coach())::text;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
update roster.entitlements set plan_code = 'starter', max_athletes = 9;
update training.entitlements set plan_code = 'starter', max_workouts = 20;
select tests.act_as('00000000-0000-4000-8000-0000000000e1', '{"aal":"aal1"}');
insert into kv select 'c0', (select code from roster.create_invite_code('x'))::text;
select tests.act_as('00000000-0000-4000-8000-0000000000e3', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'c0'));
select tests.act_as('00000000-0000-4000-8000-0000000000e1', '{"aal":"aal1"}');
insert into kv select 'c1', (select code from roster.create_invite_code('x'))::text;
select tests.act_as('00000000-0000-4000-8000-0000000000e4', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'c1'));
select tests.act_as('00000000-0000-4000-8000-0000000000e1', '{"aal":"aal1"}');
insert into kv select 'c2', (select code from roster.create_invite_code('x'))::text;
select tests.act_as('00000000-0000-4000-8000-0000000000e6', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'c2'));
select tests.act_as('00000000-0000-4000-8000-0000000000e1', '{"aal":"aal1"}');
insert into kv select 'c3', (select code from roster.create_invite_code('x'))::text;
select tests.act_as('00000000-0000-4000-8000-0000000000e8', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'c3'));
select tests.act_as('00000000-0000-4000-8000-0000000000e2', '{"aal":"aal1"}');
insert into kv select 'c4', (select code from roster.create_invite_code('x'))::text;
select tests.act_as('00000000-0000-4000-8000-0000000000e5', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'c4'));
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
update delivery.athlete_access set status = 'frozen' where athlete_user_id = '00000000-0000-4000-8000-0000000000e6';
select tests.act_as('00000000-0000-4000-8000-0000000000e1', '{"aal":"aal1"}');
select training.create_workout('91000000-0000-4000-8000-000000000001', 'Pierna', 'strength');
select training.save_workout('91000000-0000-4000-8000-000000000001', 1, p_content => '{"schema":1,"blocks":[{"key":"b1","name":"A","base_type":"free","items":[{"key":"i1","type":"cardio","duration_ms":60000}]}]}');
select training.create_workout('91000000-0000-4000-8000-000000000002', 'Core', 'strength');
select training.save_workout('91000000-0000-4000-8000-000000000002', 1, p_content => '{"schema":1,"blocks":[{"key":"b1","name":"A","base_type":"free","items":[{"key":"i1","type":"cardio","duration_ms":60000}]}]}');
select training.create_program('92000000-0000-4000-8000-000000000001', 'Fuerza', 3);
select training.create_program('92000000-0000-4000-8000-000000000002', 'Movilidad', 2);
select training.create_program('92000000-0000-4000-8000-000000000003', 'Vacio', 2);
select training.apply_program_changes('92000000-0000-4000-8000-000000000001', 1, '94000000-0000-4000-8000-000000000900', '[{"op":"add","id":"95000000-0000-4000-8000-000000000001","workout_id":"91000000-0000-4000-8000-000000000001","week":1,"weekday":1},{"op":"add","id":"95000000-0000-4000-8000-000000000002","workout_id":"91000000-0000-4000-8000-000000000002","week":1,"weekday":3},{"op":"add","id":"95000000-0000-4000-8000-000000000003","workout_id":"91000000-0000-4000-8000-000000000001","week":2,"weekday":1},{"op":"add","id":"95000000-0000-4000-8000-000000000004","workout_id":"91000000-0000-4000-8000-000000000001","week":3,"weekday":1},{"op":"phase","week":1,"phase":"base"}]');
select training.apply_program_changes('92000000-0000-4000-8000-000000000002', 1, '94000000-0000-4000-8000-000000000901', '[{"op":"add","id":"95000000-0000-4000-8000-000000000011","workout_id":"91000000-0000-4000-8000-000000000002","week":1,"weekday":1},{"op":"add","id":"95000000-0000-4000-8000-000000000012","workout_id":"91000000-0000-4000-8000-000000000002","week":2,"weekday":1}]');
select tests.act_as('00000000-0000-4000-8000-0000000000e2', '{"aal":"aal1"}');
select training.create_program('92000000-0000-4000-8000-000000000005', 'De B', 1);
select tests.act_as('00000000-0000-4000-8000-0000000000e1', '{"aal":"aal1"}');
select tests.act_as('00000000-0000-4000-8000-0000000000e1', '{"aal":"aal1"}');
select delivery.assign_program('94000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001', '[{"id":"93000000-0000-4000-8000-000000000001","athlete_user_id":"00000000-0000-4000-8000-0000000000e3","as":"main"}]'::jsonb, ((select v::date from kv where k = 'mon') + 0), ((select v::date from kv where k = 'mon') + 0));
select delivery.assign_program('94000000-0000-4000-8000-000000000002', '92000000-0000-4000-8000-000000000002', '[{"id":"93000000-0000-4000-8000-000000000002","athlete_user_id":"00000000-0000-4000-8000-0000000000e3","as":"addon"}]'::jsonb, ((select v::date from kv where k = 'mon') + 0), ((select v::date from kv where k = 'mon') + 0));
select delivery.assign_program('94000000-0000-4000-8000-000000000003', '92000000-0000-4000-8000-000000000001', '[{"id":"93000000-0000-4000-8000-000000000003","athlete_user_id":"00000000-0000-4000-8000-0000000000e4","as":"main"}]'::jsonb, ((select v::date from kv where k = 'mon') + 0), ((select v::date from kv where k = 'mon') + 0));
select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op','add','id','96000000-0000-4000-8000-000000000001','athlete_user_id','00000000-0000-4000-8000-0000000000e3','workout_id','91000000-0000-4000-8000-000000000002','date',((select v::date from kv where k = 'mon') + 8))));
insert into tap (line) select is((select count(*) from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + -7), ((select v::date from kv where k = 'mon') + 60)))::int, 0, 'sin pausa no hay nada');
select delivery.pause_program('94000000-0000-4000-8000-000000000101', array['93000000-0000-4000-8000-000000000001']::uuid[], ((select v::date from kv where k = 'mon') + 2), null, 'extend', true);
insert into tap (line) select is((select count(*) from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + -7), ((select v::date from kv where k = 'mon') + 60)))::int, 4, 'lo del programa y lo suelto que se escondio');
insert into tap (line) select is((select string_agg((scheduled_date - ((select v::date from kv where k = 'mon') + 0)) || ':' || title, ' ' order by scheduled_date) from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + 0), ((select v::date from kv where k = 'mon') + 8))), '2:Core 7:Pierna 8:Core', 'solo las fechas que pide, en su dia original');
insert into tap (line) select throws_ok($q$select * from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + 5), ((select v::date from kv where k = 'mon') + 1))$q$, '22023', null, 'fechas al reves');
insert into tap (line) select throws_ok($q$select * from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + 0), ((select v::date from kv where k = 'mon') + 500))$q$, '22023', null, 'mas de un ano');
insert into tap (line) select throws_ok($q$select * from delivery.list_paused_workouts(null, null)$q$, '22023', null, 'sin fechas');
select tests.act_as('00000000-0000-4000-8000-0000000000e2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*) from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + -7), ((select v::date from kv where k = 'mon') + 60)))::int, 0, 'otro coach no ve nada');
select tests.act_as('00000000-0000-4000-8000-0000000000e3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select count(*) from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + -7), ((select v::date from kv where k = 'mon') + 60))$q$, '42501', null, 'la atleta misma');
select tests.act_as('00000000-0000-4000-8000-0000000000e4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select count(*) from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + -7), ((select v::date from kv where k = 'mon') + 60))$q$, '42501', null, 'otro atleta');
select tests.act_as('00000000-0000-4000-8000-0000000000e7', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select count(*) from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + -7), ((select v::date from kv where k = 'mon') + 60))$q$, '42501', null, 'sin rol');
select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select count(*) from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + -7), ((select v::date from kv where k = 'mon') + 60))$q$, '42501', null, 'anonimo');
select tests.act_as_postgres(); update identity.profiles set status = 'deactivated' where user_id = '00000000-0000-4000-8000-0000000000e1';
select tests.act_as('00000000-0000-4000-8000-0000000000e1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select count(*) from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + -7), ((select v::date from kv where k = 'mon') + 60))$q$, '42501', null, 'coach desactivado');
select tests.act_as_postgres(); update identity.profiles set status = 'active' where user_id = '00000000-0000-4000-8000-0000000000e1'; update delivery.athlete_access set status = 'ended' where athlete_user_id = '00000000-0000-4000-8000-0000000000e3';
select tests.act_as('00000000-0000-4000-8000-0000000000e1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*) from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + -7), ((select v::date from kv where k = 'mon') + 60)))::int, 0, 'ya no es su atleta');
select tests.act_as_postgres(); update delivery.athlete_access set status = 'active' where athlete_user_id = '00000000-0000-4000-8000-0000000000e3';
select tests.act_as('00000000-0000-4000-8000-0000000000e1', '{"aal":"aal1"}');
select delivery.resume_program('94000000-0000-4000-8000-000000000102', array['93000000-0000-4000-8000-000000000001']::uuid[], ((select v::date from kv where k = 'mon') + 9), 'keep');
insert into tap (line) select is((select count(*) from delivery.list_paused_workouts(((select v::date from kv where k = 'mon') + -7), ((select v::date from kv where k = 'mon') + 60)))::int, 0, 'al reanudar ya no hay grises, ni lo que no cupo');

insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
