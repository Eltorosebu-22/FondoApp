-- Matriz de acceso de la migración 29 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(97);


select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'z1@example.test', '{"full_name":"U1","terms_version":"v1"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'z2@example.test', '{"full_name":"U2","terms_version":"v1"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'z3@example.test', '{"full_name":"U3","terms_version":"v1"}'),
  ('00000000-0000-4000-8000-0000000000d4', 'z4@example.test', '{"full_name":"U4","terms_version":"v1"}'),
  ('00000000-0000-4000-8000-0000000000d5', 'z5@example.test', '{"full_name":"U5","terms_version":"v1"}'),
  ('00000000-0000-4000-8000-0000000000d6', 'z6@example.test', '{"full_name":"U6","terms_version":"v1"}'),
  ('00000000-0000-4000-8000-0000000000d7', 'z7@example.test', '{"full_name":"U7","terms_version":"v1"}');
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000d7', 'admin');
create temp table kv (k text primary key, v text);
grant all on kv to public;
insert into kv values ('t0', (now() - interval '1 hour')::text), ('t1', now()::text);

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into kv select 'ta', (select identity.become_coach())::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d2');
insert into kv select 'tb', (select identity.become_coach())::text;

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
select ops.dispatch_events();
update roster.entitlements set plan_code = 'starter', max_athletes = 5 where tenant_id::text in (select v from kv);

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into kv select 'c1', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
select roster.join_with_invite_code((select v from kv where k = 'c1'));

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into kv select 'c2', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d4');
select roster.join_with_invite_code((select v from kv where k = 'c2'));

select tests.act_as('00000000-0000-4000-8000-0000000000d2');
insert into kv select 'c3', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d5');
select roster.join_with_invite_code((select v from kv where k = 'c3'));

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
select ops.dispatch_events();

-- sin permiso: se guarda la rutina, no lo sensible

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id','30000000-0000-4000-8000-000000000001','assignment_id','20000000-0000-4000-8000-000000000009','title','Suelta','started_at',(select v from kv where k='t0')::timestamptz,'completed_at',(select v from kv where k='t1')::timestamptz,'duration_s',3480,'tracking','sets','rpe',8,'notes','Pesada','felt','{"chest":2}'::jsonb,'items','[{"key":"i1","name":"Curl"}]'::jsonb,'sets','[{"item_key":"i1","set_no":1,"reps":10,"load_g":60000,"weight_mode":"total","rir":2}]'::jsonb), 0)$q$, 'sin permiso la rutina sí se guarda');
insert into tap (line) select is((select concat_ws('|', rpe, notes, felt::text) from delivery.workout_logs where id='30000000-0000-4000-8000-000000000001')::text, '{}', 'sin esfuerzo, notas ni músculos');
insert into tap (line) select is((select rir from delivery.set_results where log_id='30000000-0000-4000-8000-000000000001')::text, null, 'sin repeticiones en reserva');
insert into tap (line) select is((select load_g from delivery.set_results where log_id='30000000-0000-4000-8000-000000000001')::text, '60000', 'el peso sí');

-- dar y retirar
insert into tap (line) select throws_ok($q$select delivery.set_sensitive_consent('00000000-0000-4000-a000-000000000001', null, 'v1')$q$, '22023', null, 'sin respuesta');
insert into tap (line) select throws_ok($q$select delivery.set_sensitive_consent('00000000-0000-4000-a000-000000000001', true, 'Versión rara!')$q$, '22023', null, 'versión inválida');
insert into tap (line) select throws_ok($q$select delivery.set_sensitive_consent('00000000-0000-4000-a000-000000000001', true, null)$q$, '22023', null, 'sin versión');
insert into tap (line) select lives_ok($q$select delivery.set_sensitive_consent('00000000-0000-4000-a000-000000000001', true, 'v1')$q$, 'da permiso');
insert into tap (line) select lives_ok($q$select delivery.set_sensitive_consent('00000000-0000-4000-a000-000000000001', true, 'v1')$q$, 'reintento');
insert into tap (line) select is((select count(*) from delivery.sensitive_consents)::text, '1', 'no se duplica');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id','30000000-0000-4000-8000-000000000002','assignment_id','20000000-0000-4000-8000-000000000009','title','Suelta','started_at',(select v from kv where k='t0')::timestamptz,'completed_at',(select v from kv where k='t1')::timestamptz,'duration_s',3480,'tracking','sets','rpe',8,'notes','Pesada','felt','{"chest":2}'::jsonb,'items','[{"key":"i1","name":"Curl"}]'::jsonb,'sets','[{"item_key":"i1","set_no":1,"reps":10,"load_g":60000,"weight_mode":"total","rir":2}]'::jsonb), 0)$q$, 'guarda con permiso');
insert into tap (line) select is((select concat_ws('|', rpe, notes, felt::text) from delivery.workout_logs where id='30000000-0000-4000-8000-000000000002')::text, '8|Pesada|{"chest": 2}', 'con permiso queda todo');
insert into tap (line) select is((select rir from delivery.set_results where log_id='30000000-0000-4000-8000-000000000002')::text, '2', 'y la reserva');
insert into tap (line) select is((select count(*) from delivery.sensitive_consents)::text, '1', 've su permiso');
insert into tap (line) select lives_ok($q$select delivery.set_sensitive_consent('00000000-0000-4000-a000-000000000002', false, 'v1')$q$, 'retira el permiso');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id','30000000-0000-4000-8000-000000000002','assignment_id','20000000-0000-4000-8000-000000000009','title','Suelta','started_at',(select v from kv where k='t0')::timestamptz,'completed_at',(select v from kv where k='t1')::timestamptz,'duration_s',3000,'tracking','sets','rpe',3,'notes','Otra','felt','{"chest":2}'::jsonb,'items','[{"key":"i1","name":"Curl"}]'::jsonb,'sets','[{"item_key":"i1","set_no":1,"reps":10,"load_g":60000,"weight_mode":"total","rir":2}]'::jsonb), 1)$q$, 'corrige una rutina de antes');
insert into tap (line) select is((select concat_ws('|', rpe, notes, felt::text) from delivery.workout_logs where id='30000000-0000-4000-8000-000000000002')::text, '8|Pesada|{"chest": 2}', 'lo de antes no cambia');
insert into tap (line) select is((select duration_s from delivery.workout_logs where id='30000000-0000-4000-8000-000000000002')::text, '3000', 'lo demás sí se corrige');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id','30000000-0000-4000-8000-000000000003','assignment_id','20000000-0000-4000-8000-000000000009','title','Suelta','started_at',(select v from kv where k='t0')::timestamptz,'completed_at',(select v from kv where k='t1')::timestamptz,'duration_s',3480,'tracking','sets','rpe',8,'notes','Pesada','felt','{"chest":2}'::jsonb,'items','[{"key":"i1","name":"Curl"}]'::jsonb,'sets','[{"item_key":"i1","set_no":1,"reps":10,"load_g":60000,"weight_mode":"total","rir":2}]'::jsonb), 0)$q$, 'guarda sin permiso');
insert into tap (line) select is((select concat_ws('|', rpe, notes, felt::text) from delivery.workout_logs where id='30000000-0000-4000-8000-000000000003')::text, '{}', 'lo nuevo ya no se guarda');
insert into tap (line) select lives_ok($q$select delivery.set_sensitive_consent('00000000-0000-4000-a000-000000000001', true, 'v1')$q$, 'reenviar un sí viejo');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id','30000000-0000-4000-8000-000000000004','assignment_id','20000000-0000-4000-8000-000000000009','title','Suelta','started_at',(select v from kv where k='t0')::timestamptz,'completed_at',(select v from kv where k='t1')::timestamptz,'duration_s',3480,'tracking','sets','rpe',8,'notes','Pesada','felt','{"chest":2}'::jsonb,'items','[{"key":"i1","name":"Curl"}]'::jsonb,'sets','[{"item_key":"i1","set_no":1,"reps":10,"load_g":60000,"weight_mode":"total","rir":2}]'::jsonb), 0)$q$, 'guarda otra');
insert into tap (line) select is((select concat_ws('|', rpe, notes, felt::text) from delivery.workout_logs where id='30000000-0000-4000-8000-000000000004')::text, '{}', 'un sí viejo no revive el permiso');
insert into tap (line) select throws_ok($q$insert into delivery.sensitive_consents (id, athlete_user_id, granted, text_version) values (gen_random_uuid(), '00000000-0000-4000-8000-0000000000d3', true, 'v1')$q$, '42501', null, 'cerrado: insert into delivery.sensitive_con');
insert into tap (line) select throws_ok($q$update delivery.sensitive_consents set granted = true$q$, '42501', null, 'cerrado: update delivery.sensitive_consents');
insert into tap (line) select throws_ok($q$delete from delivery.sensitive_consents$q$, '42501', null, 'cerrado: delete from delivery.sensitive_con');
insert into tap (line) select throws_ok($q$select delivery.has_sensitive_consent('00000000-0000-4000-8000-0000000000d3')$q$, '42501', null, 'cerrado: select delivery.has_sensitive_cons');
insert into tap (line) select throws_ok($q$select identity.erase_closed()$q$, '42501', null, 'cerrado: select identity.erase_closed()');
insert into tap (line) select throws_ok($q$select delivery.on_account_erased(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'cerrado: select delivery.on_account_erased(');

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into tap (line) select is((select count(*) from delivery.sensitive_consents)::text, '0', 'su coach no ve el permiso');

select tests.act_as('00000000-0000-4000-8000-0000000000d2');
insert into tap (line) select is((select count(*) from delivery.sensitive_consents)::text, '0', 'otro coach no ve el permiso');

select tests.act_as('00000000-0000-4000-8000-0000000000d4');
insert into tap (line) select is((select count(*) from delivery.sensitive_consents)::text, '0', 'otro atleta no ve el permiso');

select tests.act_as('00000000-0000-4000-8000-0000000000d7');
insert into tap (line) select is((select count(*) from delivery.sensitive_consents)::text, '0', 'admin no ve el permiso');

select tests.act_as_postgres();
insert into tap (line) select throws_ok($q$update delivery.sensitive_consents set granted = true$q$, '42501', null, 'ni la base lo edita');
insert into tap (line) select throws_ok($q$delete from delivery.sensitive_consents$q$, '42501', null, 'ni lo borra');

select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select delivery.set_sensitive_consent('00000000-0000-4000-a000-000000000009', true, 'v1')$q$, '42501', null, 'anon: select delivery.set_sensitive_consen');
insert into tap (line) select throws_ok($q$select identity.close_my_account()$q$, '42501', null, 'anon: select identity.close_my_account()');
insert into tap (line) select throws_ok($q$select identity.reopen_my_account()$q$, '42501', null, 'anon: select identity.reopen_my_account()');
insert into tap (line) select throws_ok($q$select count(*) from delivery.sensitive_consents$q$, '42501', null, 'anon: select count(*) from delivery.sensit');

-- cerrar

select tests.act_as_postgres();
update delivery.workout_logs set shared = true, tenant_id = (select v from kv where k = 'ta')::uuid where id = '30000000-0000-4000-8000-000000000002';

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into tap (line) select is((select count(*) from delivery.workout_logs)::text, '1', 'antes de cerrar su coach ve lo que le comparte');

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into tap (line) select throws_ok($q$select identity.close_my_account()$q$, '22023', null, 'un coach no cierra aquí');
insert into tap (line) select is((select status from identity.profiles where user_id='00000000-0000-4000-8000-0000000000d1')::text, 'active', 'sigue activo');

select tests.act_as('00000000-0000-4000-8000-0000000000d7');
insert into tap (line) select throws_ok($q$select identity.close_my_account()$q$, '22023', null, 'un admin tampoco');

select tests.act_as_postgres();
insert into roster.athlete_fees (tenant_id, athlete_user_id, amount_cents, every_unit, due_on) values ((select v from kv where k='ta')::uuid, '00000000-0000-4000-8000-0000000000d3', 120000, 'month', current_date);
insert into roster.athlete_payments (id, tenant_id, athlete_user_id, amount_cents, paid_on, method, credit_before, credit_after) values (gen_random_uuid(), (select v from kv where k='ta')::uuid, '00000000-0000-4000-8000-0000000000d3', 120000, current_date, 'cash', 0, 0);
insert into delivery.athlete_maxes (id, athlete_user_id, exercise_id, base_exercise_id, exercise_name, load_g, recorded_by) values (gen_random_uuid(), '00000000-0000-4000-8000-0000000000d3', gen_random_uuid(), gen_random_uuid(), 'Curl', 100000, '00000000-0000-4000-8000-0000000000d3');

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
insert into tap (line) select lives_ok($q$select identity.close_my_account()$q$, 'cierra su cuenta');
insert into tap (line) select is((select status || (closes_at = now() + interval '30 days')::text from identity.profiles where user_id='00000000-0000-4000-8000-0000000000d3')::text, 'closingtrue', '30 días');
insert into tap (line) select lives_ok($q$select identity.close_my_account()$q$, 'cerrar dos veces');
insert into tap (line) select is((select count(*) from delivery.workout_logs)::text, '4', 'cerrada solo lee lo suyo');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id','30000000-0000-4000-8000-000000000005','assignment_id','20000000-0000-4000-8000-000000000009','title','Suelta','started_at',(select v from kv where k='t0')::timestamptz,'completed_at',(select v from kv where k='t1')::timestamptz,'duration_s',3480,'tracking','sets','rpe',8,'notes','Pesada','felt','{"chest":2}'::jsonb,'items','[{"key":"i1","name":"Curl"}]'::jsonb,'sets','[{"item_key":"i1","set_no":1,"reps":10,"load_g":60000,"weight_mode":"total","rir":2}]'::jsonb), 0)$q$, '42501', null, 'ni guarda');
insert into tap (line) select throws_ok($q$select delivery.set_sensitive_consent('00000000-0000-4000-a000-000000000003', true, 'v1')$q$, '42501', null, 'ni da permiso');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*) from identity.outbox where event_type='UserDeactivated' and payload->>'user_id'='00000000-0000-4000-8000-0000000000d3')::text, '1', 'avisa una sola vez');
insert into tap (line) select is((select identity.custom_access_token_hook(jsonb_build_object('user_id','00000000-0000-4000-8000-0000000000d3','claims','{}'::jsonb)) #>> '{claims,roles}')::text, '[]', 'su sesión queda sin rol');
select ops.dispatch_events();
select ops.dispatch_events();
select ops.dispatch_events();
insert into tap (line) select is((select status from roster.coaching_relationships where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, 'ended', 'se desconecta de su coach');

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into tap (line) select is((select count(*) from delivery.workout_logs where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'su coach ya no ve resultados');

select tests.act_as_postgres();
select identity.erase_closed();
insert into tap (line) select is((select count(*) from identity.profiles where user_id='00000000-0000-4000-8000-0000000000d3')::text, '1', 'antes de 30 días no se borra');

-- volver

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
insert into tap (line) select lives_ok($q$select identity.reopen_my_account()$q$, 'vuelve');
insert into tap (line) select lives_ok($q$select identity.reopen_my_account()$q$, 'volver dos veces');
insert into tap (line) select is((select count(*) from delivery.workout_logs)::text, '4', 'con su historial');
insert into tap (line) select is((select (closes_at is null)::text from identity.profiles where user_id='00000000-0000-4000-8000-0000000000d3')::text, 'true', 'sin fecha de borrado');

-- borrar
insert into tap (line) select lives_ok($q$select identity.close_my_account()$q$, 'cierra otra vez');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
select ops.dispatch_events();
update identity.profiles set closes_at = now() - interval '1 minute' where user_id = '00000000-0000-4000-8000-0000000000d3';

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
insert into tap (line) select throws_ok($q$select identity.reopen_my_account()$q$, '42501', null, 'vencido el plazo no vuelve');

select tests.act_as('00000000-0000-4000-8000-0000000000d4');
insert into tap (line) select lives_ok($q$select delivery.save_workout_log(jsonb_build_object('id','30000000-0000-4000-8000-000000000006','assignment_id','20000000-0000-4000-8000-000000000009','title','Suelta','started_at',(select v from kv where k='t0')::timestamptz,'completed_at',(select v from kv where k='t1')::timestamptz,'duration_s',3480,'tracking','sets','rpe',8,'notes','Pesada','felt','{"chest":2}'::jsonb,'items','[{"key":"i1","name":"Curl"}]'::jsonb,'sets','[{"item_key":"i1","set_no":1,"reps":10,"load_g":60000,"weight_mode":"total","rir":2}]'::jsonb), 0)$q$, 'otro atleta guarda lo suyo');
insert into tap (line) select throws_ok($q$select identity.erase_closed()$q$, '42501', null, 'nadie adelanta el borrado');

select tests.act_as_postgres();
update identity.profiles set status='deactivated' where user_id='00000000-0000-4000-8000-0000000000d6';

select tests.act_as('00000000-0000-4000-8000-0000000000d6');
insert into tap (line) select throws_ok($q$select identity.reopen_my_account()$q$, '42501', null, 'quien fue desactivado no se reactiva');
insert into tap (line) select throws_ok($q$select identity.close_my_account()$q$, '42501', null, 'ni cierra');

select tests.act_as_postgres();
select identity.erase_closed();
select ops.dispatch_events();
select ops.dispatch_events();
select ops.dispatch_events();
insert into tap (line) select is((select count(*) from auth.users where id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: auth.users');
insert into tap (line) select is((select count(*) from identity.profiles where user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: identity.profiles');
insert into tap (line) select is((select count(*) from identity.user_roles where user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: identity.user_roles');
insert into tap (line) select is((select count(*) from identity.athlete_access where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: identity.athlete_access');
insert into tap (line) select is((select count(*) from identity.request_access where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: identity.request_access');
insert into tap (line) select is((select count(*) from delivery.workout_logs where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: delivery.workout_logs');
insert into tap (line) select is((select count(*) from delivery.set_results where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: delivery.set_results');
insert into tap (line) select is((select count(*) from delivery.athlete_maxes where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: delivery.athlete_maxes');
insert into tap (line) select is((select count(*) from delivery.technique_notes where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: delivery.technique_notes');
insert into tap (line) select is((select count(*) from delivery.assignments where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: delivery.assignments');
insert into tap (line) select is((select count(*) from delivery.program_enrollments where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: delivery.program_enrollments');
insert into tap (line) select is((select count(*) from delivery.athlete_access where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: delivery.athlete_access');
insert into tap (line) select is((select count(*) from roster.athlete_fees where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: roster.athlete_fees');
insert into tap (line) select is((select count(*) from roster.coaching_requests where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: roster.coaching_requests');
insert into tap (line) select is((select count(*) from roster.coaching_relationships where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: roster.coaching_relationships');
insert into tap (line) select is((select count(*) from scheduling.appointments where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: scheduling.appointments');
insert into tap (line) select is((select count(*) from scheduling.athlete_limits where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: scheduling.athlete_limits');
insert into tap (line) select is((select count(*) from scheduling.athlete_access where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: scheduling.athlete_access');
insert into tap (line) select is((select count(*) from notifications.notices where user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: notifications.notices');
insert into tap (line) select is((select count(*) from notifications.deliveries where user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: notifications.deliveries');
insert into tap (line) select is((select count(*) from notifications.preferences where user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: notifications.preferences');
insert into tap (line) select is((select count(*) from notifications.push_tokens where user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: notifications.push_tokens');
insert into tap (line) select is((select count(*) from coaching.blocks where user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: coaching.blocks');
insert into tap (line) select is((select count(*) from coaching.reports where reporter_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: coaching.reports');
insert into tap (line) select is((select count(*) from coaching.athlete_access where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: coaching.athlete_access');
insert into tap (line) select is((select count(*) from training.athlete_access where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '0', 'borrado: training.athlete_access');
insert into tap (line) select is((select count(*) from identity.terms_acceptances where user_id='00000000-0000-4000-8000-0000000000d3')::text, '1', 'queda la prueba de términos');
insert into tap (line) select is((select count(*) from delivery.sensitive_consents where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '2', 'y la del permiso');
insert into tap (line) select is((select count(*) from roster.athlete_payments where athlete_user_id='00000000-0000-4000-8000-0000000000d3')::text, '1', 'los pagos son del coach');
insert into tap (line) select is((select count(*) from delivery.workout_logs where athlete_user_id='00000000-0000-4000-8000-0000000000d4')::text, '1', 'otro atleta conserva lo suyo');
insert into tap (line) select is((select count(*) from identity.profiles where user_id='00000000-0000-4000-8000-0000000000d6')::text, '1', 'un desactivado no se borra');
insert into tap (line) select is((select count(*) from ops.event_handlers where event_type='AccountErased')::text, '6', 'seis módulos borran');
insert into tap (line) select is((select count(*) from cron.job where jobname='erase-closed-accounts')::text, '1', 'una sola tarea diaria');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
