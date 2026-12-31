-- Matriz de acceso de la migración 12 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(153);

reset role;
select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'va@example.test', '{"full_name":"UA"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'vb@example.test', '{"full_name":"UB"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'vc@example.test', '{"full_name":"UC"}'),
  ('00000000-0000-4000-8000-0000000000d4', 'vd@example.test', '{"full_name":"UD"}'),
  ('00000000-0000-4000-8000-0000000000d5', 've@example.test', '{"full_name":"UE"}'),
  ('00000000-0000-4000-8000-0000000000d6', 'vf@example.test', '{"full_name":"UF"}'),
  ('00000000-0000-4000-8000-0000000000d7', 'vg@example.test', '{"full_name":"UG"}'),
  ('00000000-0000-4000-8000-0000000000d8', 'vh@example.test', '{"full_name":"UH"}'),
  ('00000000-0000-4000-8000-0000000000d9', 'vm@example.test', '{"full_name":"UM"}');
insert into delivery.sensitive_consents (id, athlete_user_id, granted, text_version) select gen_random_uuid(), id, true, 'v1' from auth.users where email like '%@example.test';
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

-- sin plan

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.save_content('50000000-0000-4000-8000-000000000001', 'tip', 'T1', 'texto', null, null, 'public', true)$q$, 'PT402', null, 'sin plan no sube');
insert into tap (line) select throws_ok($q$select coaching.request_listing()$q$, 'PT402', null, 'sin plan no pide aprobación');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.save_content('50000000-0000-4000-8000-000000000001', 'tip', 'T1', 'texto', null, null, 'public', true)$q$, '42501', 'No autorizado', 'atleta no sube');
insert into tap (line) select throws_ok($q$select coaching.request_listing()$q$, '42501', 'No autorizado', 'atleta no pide aprobación');
insert into tap (line) select throws_ok($q$select coaching.set_my_photo(true)$q$, '42501', 'No autorizado', 'atleta no pone foto de coach');
insert into tap (line) select throws_ok($q$select coaching.save_certification('50000000-0000-4000-8000-000000000009', 'x')$q$, '42501', 'No autorizado', 'atleta no agrega certificación');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'starter', now() + interval '30 days');
select billing.grant_courtesy((select v from kv where k = 'tb')::uuid, 'starter', now() + interval '30 days');

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

-- pedir aprobación

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.request_listing()$q$, '22023', null, 'perfil incompleto');
insert into tap (line) select throws_ok($q$select coaching.update_my_coach_profile(p_languages => array['x'])$q$, '22023', null, 'idioma inválido');
select coaching.update_my_coach_profile(p_slug => 'prueba-vitrina-a', p_brand_name => 'Ana', p_bio => 'Hola', p_specialties => array['strength'], p_city => 'Puebla');
insert into kv select 'rq', (select coaching.request_listing())::text;
insert into tap (line) select is((select coaching.request_listing()::text), (select v from kv where k = 'rq'), 'pedir dos veces es una');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.listing_requests where tenant_id = (select v from kv where k = 'ta')::uuid), 0, 'B no ve la solicitud de A');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.reject_listing((select v from kv where k = 'ta')::uuid, 'x')$q$, '42501', 'No autorizado', 'coach no rechaza');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.reject_listing((select v from kv where k = 'ta')::uuid, 'x')$q$, '42501', 'No autorizado', 'admin sin 2FA no rechaza');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select coaching.reject_listing((select v from kv where k = 'ta')::uuid, ' ')$q$, '22023', null, 'rechazar pide motivo');
insert into tap (line) select lives_ok($q$select coaching.reject_listing((select v from kv where k = 'ta')::uuid, 'Falta foto')$q$, 'admin rechaza');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select status || reason from coaching.listing_requests), 'rejectedFalta foto', 'el coach lee el motivo');
select coaching.request_listing();

-- contenido
insert into tap (line) select lives_ok($q$select coaching.save_content('50000000-0000-4000-8000-000000000001', 'tip', 'T1', 'texto', null, null, 'public', true)$q$, 'consejo');
select coaching.save_content('50000000-0000-4000-8000-000000000001', 'tip', 'T1', 'texto', null, null, 'public', true);
select coaching.save_content('50000000-0000-4000-8000-000000000002', 'video', 'T2', 'texto', 'https://youtu.be/abc123', null, 'athletes', true);
select coaching.save_content('50000000-0000-4000-8000-000000000003', 'tip', 'T3', 'texto', null, null, 'public', false);
insert into tap (line) select is((select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid), 3, 'reintento no duplica');
insert into tap (line) select throws_ok($q$select coaching.save_content('50000000-0000-4000-8000-000000000009', 'video', 'T9', 'texto', 'https://malo.example/a', null, 'public', true)$q$, '22023', null, 'video de otro sitio');
insert into tap (line) select throws_ok($q$select coaching.save_content('50000000-0000-4000-8000-000000000009', 'tip', 'T9', 'texto', 'https://youtu.be/abc123', null, 'public', true)$q$, '22023', null, 'consejo con video');
insert into tap (line) select throws_ok($q$select coaching.save_content('50000000-0000-4000-8000-000000000009', 'tip', 'T9', null, null, null, 'public', true)$q$, '22023', null, 'consejo sin texto');
insert into tap (line) select throws_ok($q$select coaching.save_content('50000000-0000-4000-8000-000000000009', 'tip', ' ', 'texto', null, null, 'public', true)$q$, '22023', null, 'sin título');
insert into tap (line) select throws_ok($q$select coaching.save_content('50000000-0000-4000-8000-000000000009', 'tip', 'T9', 'texto', null, null, 'todos', true)$q$, '22023', null, 'audiencia inventada');
insert into tap (line) select throws_ok($q$select coaching.save_content('50000000-0000-4000-8000-000000000001', 'video', 'T1', 'texto', 'https://youtu.be/abc123', null, 'public', true)$q$, '22023', null, 'cambiar de tipo');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.save_content('50000000-0000-4000-8000-000000000001', 'tip', 'T1', 'texto', null, null, 'public', true)$q$, '22023', null, 'B no edita lo de A');
insert into tap (line) select throws_ok($q$select coaching.set_content_deleted('50000000-0000-4000-8000-000000000001', true)$q$, '42501', 'No autorizado', 'B no borra lo de A');
insert into tap (line) select is((select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid), 0, 'aún sin aprobar: B no lo ve');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'code', (select code from roster.create_invite_code('x'))::text;

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'code'));

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid), 2, 'su atleta ve lo publicado, no el borrador');

-- rutinas

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'ex', (select training.create_exercise('Sentadilla', 'legs', '[{"code":"rectus_femoris","role":"primary"}]'))::text;
select training.create_workout('10000000-0000-4000-8000-000000000001');
select training.save_workout('10000000-0000-4000-8000-000000000001', 1, p_title => 'Espalda sana', p_content => jsonb_build_object('schema', 1, 'blocks', jsonb_build_array(jsonb_build_object('key', 'b1', 'name', 'Fuerza', 'base_type', 'sets', 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'type', 'exercise', 'exercise_id', (select v from kv where k = 'ex'), 'sets', 3))))));
select training.create_workout('10000000-0000-4000-8000-000000000002');
select training.save_workout('10000000-0000-4000-8000-000000000002', 1, p_title => 'Privada', p_content => jsonb_build_object('schema', 1, 'blocks', jsonb_build_array(jsonb_build_object('key', 'b1', 'name', 'Fuerza', 'base_type', 'sets', 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'type', 'exercise', 'exercise_id', (select v from kv where k = 'ex'), 'sets', 3))))));
select training.create_workout('10000000-0000-4000-8000-000000000003');
select training.save_workout('10000000-0000-4000-8000-000000000003', 1, p_title => 'Solo míos', p_content => jsonb_build_object('schema', 1, 'blocks', jsonb_build_array(jsonb_build_object('key', 'b1', 'name', 'Fuerza', 'base_type', 'sets', 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'type', 'exercise', 'exercise_id', (select v from kv where k = 'ex'), 'sets', 3))))));
select training.set_workout_visibility('10000000-0000-4000-8000-000000000001', 'public');
select training.set_workout_visibility('10000000-0000-4000-8000-000000000003', 'athletes');
insert into kv select 'ver', (select version from training.workouts where id = '10000000-0000-4000-8000-000000000001')::text;

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is(((select count(*)::int from coaching.coach_profiles where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from training.workouts where tenant_id = (select v from kv where k = 'ta')::uuid)), 0, 'sin aprobar: un desconocido no ve nada');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select lives_ok($q$select coaching.list_coach((select v from kv where k = 'ta')::uuid)$q$, 'admin aprueba');
insert into tap (line) select is((select count(*)::int from coaching.listing_requests where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'approved'), 1, 'la solicitud queda aprobada');

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is(((select count(*)::int from coaching.coach_profiles where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from training.workouts where tenant_id = (select v from kv where k = 'ta')::uuid)), 3, 'aprobado: perfil, un consejo y una rutina');
insert into tap (line) select is((select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'workout_id', '10000000-0000-4000-8000-000000000001', 'workout_version', (select v from kv where k = 'ver')::int, 'title', 'x', 'started_at', now() - interval '1 hour', 'completed_at', now(), 'duration_s', 1200, 'tracking', 'sets', 'rpe', 8, 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'name', 'S', 'exercise_id', (select v from kv where k = 'ex'))), 'completed_items', jsonb_build_array('i1'), 'sets', jsonb_build_array(jsonb_build_object('item_key', 'i1', 'set_no', 1, 'reps', 5, 'load_g', 50000, 'weight_mode', 'total'))), 0)), 1, 'sin coach guarda la rutina gratis');
insert into tap (line) select is((select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'workout_id', '10000000-0000-4000-8000-000000000001', 'workout_version', (select v from kv where k = 'ver')::int, 'title', 'x', 'started_at', now() - interval '1 hour', 'completed_at', now(), 'duration_s', 1200, 'tracking', 'sets', 'rpe', 8, 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'name', 'S', 'exercise_id', (select v from kv where k = 'ex'))), 'completed_items', jsonb_build_array('i1'), 'sets', jsonb_build_array(jsonb_build_object('item_key', 'i1', 'set_no', 1, 'reps', 5, 'load_g', 50000, 'weight_mode', 'total'))), 0)), 1, 'reintento no duplica');
insert into tap (line) select is((select title || region_sets::text || shared || (tenant_id is null) from delivery.workout_logs), 'Espalda sana{"quadriceps": 1}falsetrue', 'completa y solo suya');
insert into tap (line) select is((select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'workout_id', '10000000-0000-4000-8000-000000000001', 'workout_version', (select v from kv where k = 'ver')::int, 'title', 'x', 'started_at', now() - interval '1 hour', 'completed_at', now(), 'duration_s', 1200, 'tracking', 'sets', 'rpe', 9, 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'name', 'S', 'exercise_id', (select v from kv where k = 'ex'))), 'completed_items', jsonb_build_array('i1'), 'sets', jsonb_build_array(jsonb_build_object('item_key', 'i1', 'set_no', 1, 'reps', 5, 'load_g', 50000, 'weight_mode', 'total'))), 1)), 2, 'la edita');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000002', 'workout_id', '10000000-0000-4000-8000-000000000002', 'workout_version', (select v from kv where k = 'ver')::int, 'title', 'x', 'started_at', now() - interval '1 hour', 'completed_at', now(), 'duration_s', 1200, 'tracking', 'sets', 'rpe', 8, 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'name', 'S', 'exercise_id', (select v from kv where k = 'ex'))), 'completed_items', jsonb_build_array('i1'), 'sets', jsonb_build_array(jsonb_build_object('item_key', 'i1', 'set_no', 1, 'reps', 5, 'load_g', 50000, 'weight_mode', 'total'))), 0)$q$, '42501', null, 'privada no');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000002', 'workout_id', '10000000-0000-4000-8000-000000000003', 'workout_version', (select v from kv where k = 'ver')::int, 'title', 'x', 'started_at', now() - interval '1 hour', 'completed_at', now(), 'duration_s', 1200, 'tracking', 'sets', 'rpe', 8, 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'name', 'S', 'exercise_id', (select v from kv where k = 'ex'))), 'completed_items', jsonb_build_array('i1'), 'sets', jsonb_build_array(jsonb_build_object('item_key', 'i1', 'set_no', 1, 'reps', 5, 'load_g', 50000, 'weight_mode', 'total'))), 0)$q$, '42501', null, 'la de atletas no');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000002', 'workout_id', '10000000-0000-4000-8000-000000000099', 'workout_version', (select v from kv where k = 'ver')::int, 'title', 'x', 'started_at', now() - interval '1 hour', 'completed_at', now(), 'duration_s', 1200, 'tracking', 'sets', 'rpe', 8, 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'name', 'S', 'exercise_id', (select v from kv where k = 'ex'))), 'completed_items', jsonb_build_array('i1'), 'sets', jsonb_build_array(jsonb_build_object('item_key', 'i1', 'set_no', 1, 'reps', 5, 'load_g', 50000, 'weight_mode', 'total'))), 0)$q$, '42501', null, 'inventada no');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000002', 'title', 'x', 'started_at', now() - interval '1 hour', 'completed_at', now(), 'duration_s', 1200, 'tracking', 'sets', 'rpe', 8, 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'name', 'S', 'exercise_id', (select v from kv where k = 'ex'))), 'completed_items', jsonb_build_array('i1'), 'sets', jsonb_build_array(jsonb_build_object('item_key', 'i1', 'set_no', 1, 'reps', 5, 'load_g', 50000, 'weight_mode', 'total'))), 0)$q$, '42501', null, 'suelta sin rutina no');
insert into tap (line) select throws_ok($q$select delivery.record_max('50000000-0000-4000-8000-000000000070', (select v from kv where k = 'ex')::uuid, 50000)$q$, '42501', null, '1RM sin coach no');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000003', 'workout_id', '10000000-0000-4000-8000-000000000003', 'workout_version', (select v from kv where k = 'ver')::int, 'title', 'x', 'started_at', now() - interval '1 hour', 'completed_at', now(), 'duration_s', 1200, 'tracking', 'sets', 'rpe', 8, 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'name', 'S', 'exercise_id', (select v from kv where k = 'ex'))), 'completed_items', jsonb_build_array('i1'), 'sets', jsonb_build_array(jsonb_build_object('item_key', 'i1', 'set_no', 1, 'reps', 5, 'load_g', 50000, 'weight_mode', 'total'))), 0)), 1, 'su atleta guarda la de sus atletas');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000004', 'workout_id', '10000000-0000-4000-8000-000000000002', 'workout_version', (select v from kv where k = 'ver')::int, 'title', 'x', 'started_at', now() - interval '1 hour', 'completed_at', now(), 'duration_s', 1200, 'tracking', 'sets', 'rpe', 8, 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'name', 'S', 'exercise_id', (select v from kv where k = 'ex'))), 'completed_items', jsonb_build_array('i1'), 'sets', jsonb_build_array(jsonb_build_object('item_key', 'i1', 'set_no', 1, 'reps', 5, 'load_g', 50000, 'weight_mode', 'total'))), 0)$q$, '42501', null, 'su atleta no la privada');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 0, 'A no ve esos resultados');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from delivery.workout_logs), 0, 'B no ve esos resultados');

-- quitar

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.moderate_content('50000000-0000-4000-8000-000000000001', 'x')$q$, '42501', 'No autorizado', 'coach no quita contenido');
insert into tap (line) select throws_ok($q$select training.moderate_workout('10000000-0000-4000-8000-000000000001', 'x')$q$, '42501', 'No autorizado', 'coach no quita rutinas');
insert into tap (line) select throws_ok($q$select coaching.resolve_reports('coach', (select v from kv where k = 'ta')::uuid)$q$, '42501', 'No autorizado', 'coach no cierra reportes');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.moderate_content('50000000-0000-4000-8000-000000000001', 'x')$q$, '42501', 'No autorizado', 'otra persona no quita contenido');
insert into tap (line) select throws_ok($q$select training.moderate_workout('10000000-0000-4000-8000-000000000001', 'x')$q$, '42501', 'No autorizado', 'otra persona no quita rutinas');
insert into tap (line) select throws_ok($q$select coaching.resolve_reports('coach', (select v from kv where k = 'ta')::uuid)$q$, '42501', 'No autorizado', 'otra persona no cierra reportes');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.moderate_content('50000000-0000-4000-8000-000000000001', 'x')$q$, '42501', 'No autorizado', 'admin sin 2FA no quita contenido');
insert into tap (line) select throws_ok($q$select training.moderate_workout('10000000-0000-4000-8000-000000000001', 'x')$q$, '42501', 'No autorizado', 'admin sin 2FA no quita rutinas');
insert into tap (line) select throws_ok($q$select coaching.resolve_reports('coach', (select v from kv where k = 'ta')::uuid)$q$, '42501', 'No autorizado', 'admin sin 2FA no cierra reportes');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is(((select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from training.workouts where tenant_id = (select v from kv where k = 'ta')::uuid)), 2, 'admin ve solo lo público');
insert into tap (line) select throws_ok($q$select coaching.moderate_content('50000000-0000-4000-8000-000000000001', '')$q$, '22023', null, 'quitar pide motivo');
insert into tap (line) select throws_ok($q$select training.moderate_workout('10000000-0000-4000-8000-000000000002', 'x')$q$, 'P0002', null, 'no toca lo privado');
select coaching.moderate_content('50000000-0000-4000-8000-000000000001', 'Copia');
select training.moderate_workout('10000000-0000-4000-8000-000000000001', 'Peligrosa');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is(((select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from training.workouts where tenant_id = (select v from kv where k = 'ta')::uuid)), 0, 'quitado: ya no se ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'ni por enlace');
insert into tap (line) select throws_ok($q$select delivery.save_workout_log(jsonb_build_object('id', '30000000-0000-4000-8000-000000000006', 'workout_id', '10000000-0000-4000-8000-000000000001', 'workout_version', (select v from kv where k = 'ver')::int, 'title', 'x', 'started_at', now() - interval '1 hour', 'completed_at', now(), 'duration_s', 1200, 'tracking', 'sets', 'rpe', 8, 'items', jsonb_build_array(jsonb_build_object('key', 'i1', 'name', 'S', 'exercise_id', (select v from kv where k = 'ex'))), 'completed_items', jsonb_build_array('i1'), 'sets', jsonb_build_array(jsonb_build_object('item_key', 'i1', 'set_no', 1, 'reps', 5, 'load_g', 50000, 'weight_mode', 'total'))), 0)$q$, '42501', null, 'ni se registra');
insert into tap (line) select is((select (select count(*) from coaching.content_removals)::int + (select count(*) from training.workout_removals)::int), 0, 'otros no leen motivos');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select (select count(*) from coaching.content_removals)::int + (select count(*) from training.workout_removals)::int), 0, 'B no lee motivos');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is(((select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from training.workouts where tenant_id = (select v from kv where k = 'ta')::uuid)), 4, 'su atleta lo sigue viendo');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select (select count(*) from coaching.content_removals)::int + (select count(*) from training.workout_removals)::int), 2, 'el coach lee los motivos');
select coaching.save_content('50000000-0000-4000-8000-000000000001', 'tip', 'T1', 'texto', null, null, 'athletes', true);
select coaching.save_content('50000000-0000-4000-8000-000000000001', 'tip', 'T1', 'texto', null, null, 'public', true);

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid), 0, 'el coach no lo regresa');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select coaching.moderate_content('50000000-0000-4000-8000-000000000001', null);
select training.moderate_workout('10000000-0000-4000-8000-000000000001', null);

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is(((select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from training.workouts where tenant_id = (select v from kv where k = 'ta')::uuid)), 2, 'el admin lo devuelve');

-- reportar y bloquear
select coaching.report('content', '50000000-0000-4000-8000-000000000001', 'spam');
select coaching.report('content', '50000000-0000-4000-8000-000000000001', 'spam');
select coaching.report('workout', '10000000-0000-4000-8000-000000000001', 'spam');
select coaching.report('coach', (select v from kv where k = 'ta')::uuid, 'spam');
insert into tap (line) select throws_ok($q$select coaching.report('workout', '10000000-0000-4000-8000-000000000002', 'spam')$q$, 'P0002', null, 'no reporta lo que no ve');
insert into tap (line) select throws_ok($q$select coaching.report('content', '50000000-0000-4000-8000-000000000003', 'spam')$q$, 'P0002', null, 'ni un borrador');
insert into tap (line) select throws_ok($q$select coaching.report('coach', (select v from kv where k = 'ta')::uuid, 'x')$q$, '22023', null, 'motivo inventado');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.reports), 0, 'D no lee reportes');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.reports), 0, 'A no lee reportes');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from coaching.reports), 3, 'admin lee, sin repetidos');
select coaching.resolve_reports('content', '50000000-0000-4000-8000-000000000001');
insert into tap (line) select is((select count(*)::int from coaching.reports where resolved_at is null), 2, 'cerrado');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
select coaching.set_coach_blocked((select v from kv where k = 'ta')::uuid, true);
insert into tap (line) select is(((select count(*)::int from coaching.coach_profiles where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from training.workouts where tenant_id = (select v from kv where k = 'ta')::uuid)), 0, 'bloqueado: no ve nada');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'bloqueado: ni por enlace');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.blocks), 0, 'el coach no se entera');
insert into tap (line) select throws_ok($q$select coaching.set_coach_blocked((select v from kv where k = 'ta')::uuid, true)$q$, 'P0002', null, 'no a sí mismo');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select is(((select count(*)::int from coaching.coach_profiles where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from training.workouts where tenant_id = (select v from kv where k = 'ta')::uuid)), 3, 'a otros no les afecta');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.set_coach_blocked((select v from kv where k = 'ta')::uuid, true)$q$, '22023', null, 'no a su coach actual');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
select coaching.set_coach_blocked((select v from kv where k = 'ta')::uuid, false);
insert into tap (line) select is(((select count(*)::int from coaching.coach_profiles where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from training.workouts where tenant_id = (select v from kv where k = 'ta')::uuid)), 3, 'desbloquea');

-- se acaba el plan

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.end_courtesy((select v from kv where k = 'ta')::uuid);

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is(((select count(*)::int from coaching.coach_profiles where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from training.workouts where tenant_id = (select v from kv where k = 'ta')::uuid)), 0, 'sin plan se oculta');
insert into tap (line) select throws_ok($q$select roster.send_coaching_request((select v from kv where k = 'ta')::uuid)$q$, '22023', null, 'y no recibe solicitudes');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid), 0, 'su atleta congelado no ve contenido');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid), 3, 'el coach ve lo suyo');
insert into tap (line) select throws_ok($q$select coaching.save_content('50000000-0000-4000-8000-000000000001', 'tip', 'T1', 'texto', null, null, 'public', true)$q$, 'PT402', null, 'pero no lo edita');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'starter', now() + interval '30 days');

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is(((select count(*)::int from coaching.coach_profiles where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from coaching.contents where tenant_id = (select v from kv where k = 'ta')::uuid) + (select count(*)::int from training.workouts where tenant_id = (select v from kv where k = 'ta')::uuid)), 3, 'vuelve solo al pagar');

-- archivos

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.set_my_photo(true)$q$, '22023', null, 'foto sin archivo');
insert into tap (line) select lives_ok($q$insert into storage.objects (bucket_id, name) values ('coach-photos', (select v from kv where k = 'ta') || '/photo')$q$, 'sube su foto');
insert into tap (line) select lives_ok($q$select coaching.set_my_photo(true)$q$, 'activa su foto');
insert into tap (line) select throws_ok($q$insert into storage.objects (bucket_id, name) values ('coach-photos', (select v from kv where k = 'ta') || '/otra')$q$, '42501', null, 'otra ruta no');
insert into tap (line) select throws_ok($q$insert into storage.objects (bucket_id, name) values ('coach-photos', (select v from kv where k = 'tb') || '/photo')$q$, '42501', null, 'carpeta ajena no');
insert into tap (line) select throws_ok($q$insert into storage.objects (bucket_id, name) values ('coach-certificates', (select v from kv where k = 'ta') || '/50000000-0000-4000-8000-000000000020')$q$, '42501', null, 'archivo sin certificación no');
select coaching.save_certification('50000000-0000-4000-8000-000000000020', 'Funcional', null, 2019::smallint);
insert into tap (line) select lives_ok($q$insert into storage.objects (bucket_id, name) values ('coach-certificates', (select v from kv where k = 'ta') || '/50000000-0000-4000-8000-000000000020')$q$, 'sube su certificado');
insert into tap (line) select throws_ok($q$select coaching.save_certification('50000000-0000-4000-8000-000000000021', 'x', null, 1200::smallint)$q$, '22023', null, 'año inválido');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.save_certification('50000000-0000-4000-8000-000000000020', 'x')$q$, '22023', null, 'B no edita la de A');
insert into tap (line) select throws_ok($q$select coaching.delete_certification('50000000-0000-4000-8000-000000000020')$q$, '42501', 'No autorizado', 'B no la borra');
insert into tap (line) select throws_ok($q$insert into storage.objects (bucket_id, name) values ('coach-certificates', (select v from kv where k = 'ta') || '/50000000-0000-4000-8000-000000000020')$q$, '42501', null, 'B no sube ahí');
insert into tap (line) select is((select count(*)::int from storage.objects where bucket_id like 'coach-%'), 0, 'B no abre archivos de A');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.certifications), 1, 'se ve la certificación');
insert into tap (line) select is((select count(*)::int from storage.objects where bucket_id like 'coach-%'), 0, 'pero no su archivo');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from storage.objects where bucket_id like 'coach-%'), 0, 'admin sin 2FA no abre archivos');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select string_agg(bucket_id, ',') from storage.objects where bucket_id like 'coach-%'), 'coach-certificates', 'admin abre el certificado');

-- cerrado

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$insert into coaching.contents (id) values (gen_random_uuid())$q$, '42501', null, 'coach cerrado: insert into coaching.contents (id) values (gen_ran');
insert into tap (line) select throws_ok($q$update coaching.contents set audience = 'public'$q$, '42501', null, 'coach cerrado: update coaching.contents set audience = public');
insert into tap (line) select throws_ok($q$delete from coaching.reports$q$, '42501', null, 'coach cerrado: delete from coaching.reports');
insert into tap (line) select throws_ok($q$insert into coaching.blocks values (gen_random_uuid(), gen_random_uuid())$q$, '42501', null, 'coach cerrado: insert into coaching.blocks values (gen_random_uui');
insert into tap (line) select throws_ok($q$delete from training.workout_removals$q$, '42501', null, 'coach cerrado: delete from training.workout_removals');
insert into tap (line) select throws_ok($q$delete from coaching.content_removals$q$, '42501', null, 'coach cerrado: delete from coaching.content_removals');
insert into tap (line) select throws_ok($q$update coaching.listing_requests set status = 'approved'$q$, '42501', null, 'coach cerrado: update coaching.listing_requests set status = app');
insert into tap (line) select throws_ok($q$insert into coaching.certifications (id) values (gen_random_uuid())$q$, '42501', null, 'coach cerrado: insert into coaching.certifications (id) values (g');
insert into tap (line) select throws_ok($q$update coaching.coach_profiles set has_plan = true$q$, '42501', null, 'coach cerrado: update coaching.coach_profiles set has_plan = true');
insert into tap (line) select throws_ok($q$select coaching.my_tenant_with_plan()$q$, '42501', null, 'coach cerrado: select coaching.my_tenant_with_plan()');
insert into tap (line) select throws_ok($q$select coaching.purge_deleted()$q$, '42501', null, 'coach cerrado: select coaching.purge_deleted()');
insert into tap (line) select throws_ok($q$select training.can_log_workout('10000000-0000-4000-8000-000000000001')$q$, '42501', null, 'coach cerrado: select training.can_log_workout(10000000-0000-400');
insert into tap (line) select throws_ok($q$select coaching.on_entitlements_changed(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'coach cerrado: select coaching.on_entitlements_changed(gen_random');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$insert into coaching.contents (id) values (gen_random_uuid())$q$, '42501', null, 'admin cerrado: insert into coaching.contents (id) values (gen_ran');
insert into tap (line) select throws_ok($q$update coaching.contents set audience = 'public'$q$, '42501', null, 'admin cerrado: update coaching.contents set audience = public');
insert into tap (line) select throws_ok($q$delete from coaching.reports$q$, '42501', null, 'admin cerrado: delete from coaching.reports');
insert into tap (line) select throws_ok($q$insert into coaching.blocks values (gen_random_uuid(), gen_random_uuid())$q$, '42501', null, 'admin cerrado: insert into coaching.blocks values (gen_random_uui');
insert into tap (line) select throws_ok($q$delete from training.workout_removals$q$, '42501', null, 'admin cerrado: delete from training.workout_removals');
insert into tap (line) select throws_ok($q$delete from coaching.content_removals$q$, '42501', null, 'admin cerrado: delete from coaching.content_removals');
insert into tap (line) select throws_ok($q$update coaching.listing_requests set status = 'approved'$q$, '42501', null, 'admin cerrado: update coaching.listing_requests set status = app');
insert into tap (line) select throws_ok($q$insert into coaching.certifications (id) values (gen_random_uuid())$q$, '42501', null, 'admin cerrado: insert into coaching.certifications (id) values (g');
insert into tap (line) select throws_ok($q$update coaching.coach_profiles set has_plan = true$q$, '42501', null, 'admin cerrado: update coaching.coach_profiles set has_plan = true');
insert into tap (line) select throws_ok($q$select coaching.my_tenant_with_plan()$q$, '42501', null, 'admin cerrado: select coaching.my_tenant_with_plan()');
insert into tap (line) select throws_ok($q$select coaching.purge_deleted()$q$, '42501', null, 'admin cerrado: select coaching.purge_deleted()');
insert into tap (line) select throws_ok($q$select training.can_log_workout('10000000-0000-4000-8000-000000000001')$q$, '42501', null, 'admin cerrado: select training.can_log_workout(10000000-0000-400');
insert into tap (line) select throws_ok($q$select coaching.on_entitlements_changed(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'admin cerrado: select coaching.on_entitlements_changed(gen_random');

select tests.act_as_anon();
insert into tap (line) select throws_ok($q$insert into coaching.contents (id) values (gen_random_uuid())$q$, '42501', null, 'anon: insert into coaching.contents (id) values (gen_ran');
insert into tap (line) select throws_ok($q$update coaching.contents set audience = 'public'$q$, '42501', null, 'anon: update coaching.contents set audience = public');
insert into tap (line) select throws_ok($q$delete from coaching.reports$q$, '42501', null, 'anon: delete from coaching.reports');
insert into tap (line) select throws_ok($q$insert into coaching.blocks values (gen_random_uuid(), gen_random_uuid())$q$, '42501', null, 'anon: insert into coaching.blocks values (gen_random_uui');
insert into tap (line) select throws_ok($q$delete from training.workout_removals$q$, '42501', null, 'anon: delete from training.workout_removals');
insert into tap (line) select throws_ok($q$delete from coaching.content_removals$q$, '42501', null, 'anon: delete from coaching.content_removals');
insert into tap (line) select throws_ok($q$update coaching.listing_requests set status = 'approved'$q$, '42501', null, 'anon: update coaching.listing_requests set status = app');
insert into tap (line) select throws_ok($q$insert into coaching.certifications (id) values (gen_random_uuid())$q$, '42501', null, 'anon: insert into coaching.certifications (id) values (g');
insert into tap (line) select throws_ok($q$update coaching.coach_profiles set has_plan = true$q$, '42501', null, 'anon: update coaching.coach_profiles set has_plan = true');
insert into tap (line) select throws_ok($q$select coaching.my_tenant_with_plan()$q$, '42501', null, 'anon: select coaching.my_tenant_with_plan()');
insert into tap (line) select throws_ok($q$select coaching.purge_deleted()$q$, '42501', null, 'anon: select coaching.purge_deleted()');
insert into tap (line) select throws_ok($q$select training.can_log_workout('10000000-0000-4000-8000-000000000001')$q$, '42501', null, 'anon: select training.can_log_workout(10000000-0000-400');
insert into tap (line) select throws_ok($q$select coaching.on_entitlements_changed(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'anon: select coaching.on_entitlements_changed(gen_random');
insert into tap (line) select throws_ok($q$select 1 from coaching.contents$q$, '42501', null, 'anon: select 1 from coaching.contents');
insert into tap (line) select throws_ok($q$select 1 from coaching.certifications$q$, '42501', null, 'anon: select 1 from coaching.certifications');
insert into tap (line) select throws_ok($q$select coaching.visible_tenants()$q$, '42501', null, 'anon: select coaching.visible_tenants()');
insert into tap (line) select throws_ok($q$select coaching.save_content('50000000-0000-4000-8000-000000000001', 'tip', 'T1', 'texto', null, null, 'public', true)$q$, '42501', null, 'anon: select coaching.save_content(50000000-0000-4000-8');
insert into tap (line) select throws_ok($q$select coaching.report('coach', gen_random_uuid(), 'spam')$q$, '42501', null, 'anon: select coaching.report(coach, gen_random_uuid(),');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, '42501', null, 'anon: select training.get_workout(10000000-0000-4000-80');
insert into tap (line) select throws_ok($q$select training.moderate_workout('10000000-0000-4000-8000-000000000001', 'x')$q$, '42501', null, 'anon: select training.moderate_workout(10000000-0000-40');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select identity.deactivate_user('00000000-0000-4000-8000-0000000000d4');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.report('coach', (select v from kv where k = 'ta')::uuid, 'spam')$q$, '42501', 'No autorizado', 'desactivado no reporta');
insert into tap (line) select throws_ok($q$select coaching.set_coach_blocked((select v from kv where k = 'ta')::uuid, true)$q$, '42501', 'No autorizado', 'desactivado no bloquea');

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('coaching', 'training', 'delivery') and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no ejecuta nada');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('coaching', 'training') and c.relkind = 'r' and not c.relrowsecurity), 0, 'toda tabla tiene RLS');
insert into tap (line) select is((select string_agg(id || public, ',' order by id) from storage.buckets where id like 'coach-%'), 'coach-certificatesfalse,coach-photostrue', 'solo la foto es pública');
insert into tap (line) select is((select count(*)::int from audit.log where table_name in ('content_removals', 'workout_removals') and coalesce(after, before) ->> 'tenant_id' = (select v from kv where k = 'ta')), 4, 'la bitácora guarda qué se quitó y devolvió');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
