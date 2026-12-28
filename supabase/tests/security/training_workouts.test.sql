-- Matriz de acceso de la migración 5 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(140);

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

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'ta', (select identity.become_coach())::text;
insert into tap (line) select throws_ok($q$select training.create_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'sin preparar: aviso claro');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'tb', (select identity.become_coach())::text;

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
update roster.entitlements set plan_code = 'starter', max_athletes = 3;
update training.entitlements set plan_code = 'starter', max_workouts = 10;

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'eb', (select training.create_exercise('De B', 'legs'))::text;
insert into kv select 'fb', (select training.create_format('FB', 'hybrid', 'sets'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select max_workouts from training.entitlements), 10, 'límite de 10 rutinas');
insert into kv select 'e', (select training.create_exercise('Curl', 'arms', '[{"code":"biceps_brachii","role":"primary"}]'))::text;
insert into tap (line) select lives_ok($q$select training.create_workout('10000000-0000-4000-8000-000000000001', 'Pierna')$q$, 'crea');
insert into tap (line) select lives_ok($q$select training.create_workout('10000000-0000-4000-8000-000000000001')$q$, 'reintento con el mismo id');
insert into tap (line) select is((select count(*)::int from training.workouts), 1, 'no se duplica');

-- guardar
insert into tap (line) select is((select training.save_workout('10000000-0000-4000-8000-000000000001', 1, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s"}]}]}', (select v from kv where k = 'e'))::jsonb)), 2, 'guarda y sube la versión');
insert into tap (line) select is((select training.save_workout('10000000-0000-4000-8000-000000000001', 1, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s"}]}]}', (select v from kv where k = 'e'))::jsonb)), 2, 'reintento igual no la sube');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 1, p_title => 'x')$q$, 'PT409', null, 'otro dispositivo guardó antes');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 2, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s","load":{"unit":"kg","value":60.5}}]}]}', (select v from kv where k = 'e'))::jsonb)$q$, '22023', null, 'contenido inválido: gramos con decimales');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 2, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s","load":{"unit":"lb","value":1}}]}]}', (select v from kv where k = 'e'))::jsonb)$q$, '22023', null, 'contenido inválido: unidad inventada');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 2, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s","reps":{"min":12,"max":8}}]}]}', (select v from kv where k = 'e'))::jsonb)$q$, '22023', null, 'contenido inválido: rango al revés');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 2, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s","tempo":[1,2,3]}]}]}', (select v from kv where k = 'e'))::jsonb)$q$, '22023', null, 'contenido inválido: tempo incompleto');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 2, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s","video_url":"https://evil.com"}]}]}', (select v from kv where k = 'e'))::jsonb)$q$, '22023', null, 'contenido inválido: video de otro sitio');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 2, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s","x":1}]}]}', (select v from kv where k = 'e'))::jsonb)$q$, '22023', null, 'contenido inválido: campo desconocido');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 2, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s","technique":{"type":"cluster"}}]}]}', (select v from kv where k = 'e'))::jsonb)$q$, '22023', null, 'contenido inválido: técnica incompleta');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 2, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s","set_list":[{"reps":1}]}]}]}', (select v from kv where k = 'e'))::jsonb)$q$, '22023', null, 'contenido inválido: serie sin tipo');
insert into tap (line) select lives_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 2, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s","sets":5,"reps":"10-8-6","load":{"unit":"pct_1rm","value":82.5},"tempo":[3,1,"X",0],"technique":{"type":"drop_set","drops":2,"drop_pct":20},"set_list":[{"kind":"top","reps":5}]}]}]}', (select v from kv where k = 'e'))::jsonb)$q$, 'prescripción completa válida');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 3, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s"}]}]}', (select v from kv where k = 'eb'))::jsonb)$q$, '22023', null, 'no usa ejercicio de otro coach');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 3, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%1$s","alternative_exercise_id":"%2$s"}]}]}', (select v from kv where k = 'e'), (select v from kv where k = 'eb'))::jsonb)$q$, '22023', null, 'ni como alternativo');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 3, p_content => format('{"schema":1,"blocks":[{"key":"b","name":"F","base_type":"sets","format_id":"%s","items":[]}]}', (select v from kv where k = 'fb'))::jsonb)$q$, '22023', null, 'no usa formato de otro coach');

-- vaciar por error y regresar
insert into tap (line) select lives_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 3, p_content => '{"schema":1,"blocks":[]}')$q$, 'vacía y guarda');
insert into tap (line) select is((select training.save_workout('10000000-0000-4000-8000-000000000001', 4, p_content => (select data -> 'content' from training.workout_versions where workout_id = '10000000-0000-4000-8000-000000000001' and version = 3))), 5, 'regresa a la versión anterior');
insert into tap (line) select is((select content #>> '{blocks,0,items,0,sets}' from training.workouts), '5', 'la rutina volvió completa');
insert into tap (line) select is((select count(*)::int from training.workout_versions), 4, 'versiones guardadas');

-- quién ve qué

select tests.act_as_postgres();
insert into training.athlete_access (tenant_id, athlete_user_id, status, version) values ((select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d3', 'active', 1), ((select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d4', 'frozen', 1), ((select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d5', 'ended', 1);

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'privada: atleta activo no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'privada: atleta activo no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'privada: congelado no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'privada: congelado no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'privada: ex atleta no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'privada: ex atleta no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'privada: desconocido no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'privada: desconocido no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'privada: otro coach no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'privada: otro coach no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'privada: admin no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'privada: admin no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select training.set_workout_visibility('10000000-0000-4000-8000-000000000001', 'athletes')$q$, 'comparte con sus atletas');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 1, 'atletas: atleta activo la ve');
insert into tap (line) select is((select training.get_workout('10000000-0000-4000-8000-000000000001') #>> '{exercises,0,name}'), 'Curl', 'atletas: atleta activo recibe el ejercicio');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'atletas: congelado no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'atletas: congelado no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'atletas: ex atleta no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'atletas: ex atleta no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'atletas: desconocido no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'atletas: desconocido no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'atletas: otro coach no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'atletas: otro coach no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'atletas: admin no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'atletas: admin no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select training.set_workout_visibility('10000000-0000-4000-8000-000000000001', 'public')$q$, 'comparte con todos');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 1, 'pública sin directorio: atleta activo la ve');
insert into tap (line) select is((select training.get_workout('10000000-0000-4000-8000-000000000001') #>> '{exercises,0,name}'), 'Curl', 'pública sin directorio: atleta activo recibe el ejercicio');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'pública sin directorio: congelado no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'pública sin directorio: congelado no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'pública sin directorio: ex atleta no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'pública sin directorio: ex atleta no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'pública sin directorio: desconocido no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'pública sin directorio: desconocido no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'pública sin directorio: otro coach no la ve');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'pública sin directorio: otro coach no la abre');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 1, 'pública sin directorio: admin la ve para poder quitarla (ADR-053)');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, 'P0002', null, 'pública sin directorio: admin no la abre');

select tests.act_as_postgres();
update training.coaches set is_listed = true where tenant_id = (select v from kv where k = 'ta')::uuid;

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 1, 'pública en directorio: atleta activo la ve');
insert into tap (line) select is((select training.get_workout('10000000-0000-4000-8000-000000000001') #>> '{exercises,0,name}'), 'Curl', 'pública en directorio: atleta activo recibe el ejercicio');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 1, 'pública en directorio: congelado la ve');
insert into tap (line) select is((select training.get_workout('10000000-0000-4000-8000-000000000001') #>> '{exercises,0,name}'), 'Curl', 'pública en directorio: congelado recibe el ejercicio');

select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 1, 'pública en directorio: ex atleta la ve');
insert into tap (line) select is((select training.get_workout('10000000-0000-4000-8000-000000000001') #>> '{exercises,0,name}'), 'Curl', 'pública en directorio: ex atleta recibe el ejercicio');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 1, 'pública en directorio: desconocido la ve');
insert into tap (line) select is((select training.get_workout('10000000-0000-4000-8000-000000000001') #>> '{exercises,0,name}'), 'Curl', 'pública en directorio: desconocido recibe el ejercicio');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 1, 'pública en directorio: otro coach la ve');
insert into tap (line) select is((select training.get_workout('10000000-0000-4000-8000-000000000001') #>> '{exercises,0,name}'), 'Curl', 'pública en directorio: otro coach recibe el ejercicio');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 1, 'pública en directorio: admin la ve');
insert into tap (line) select is((select training.get_workout('10000000-0000-4000-8000-000000000001') #>> '{exercises,0,name}'), 'Curl', 'pública en directorio: admin recibe el ejercicio');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select (select count(*) from training.workout_versions)::int + (select count(*) from training.exercises where id = (select v from kv where k = 'e')::uuid)::int + (select count(*) from training.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid)::int), 0, 'atleta activo: ni versiones, ni biblioteca, ni límite');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select (select count(*) from training.workout_versions)::int + (select count(*) from training.exercises where id = (select v from kv where k = 'e')::uuid)::int + (select count(*) from training.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid)::int), 0, 'congelado: ni versiones, ni biblioteca, ni límite');

select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select is((select (select count(*) from training.workout_versions)::int + (select count(*) from training.exercises where id = (select v from kv where k = 'e')::uuid)::int + (select count(*) from training.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid)::int), 0, 'ex atleta: ni versiones, ni biblioteca, ni límite');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select is((select (select count(*) from training.workout_versions)::int + (select count(*) from training.exercises where id = (select v from kv where k = 'e')::uuid)::int + (select count(*) from training.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid)::int), 0, 'desconocido: ni versiones, ni biblioteca, ni límite');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select (select count(*) from training.workout_versions)::int + (select count(*) from training.exercises where id = (select v from kv where k = 'e')::uuid)::int + (select count(*) from training.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid)::int), 0, 'otro coach: ni versiones, ni biblioteca, ni límite');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select (select count(*) from training.workout_versions)::int + (select count(*) from training.exercises where id = (select v from kv where k = 'e')::uuid)::int + (select count(*) from training.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid)::int), 0, 'admin: ni versiones, ni biblioteca, ni límite');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.athlete_access), 1, 'atleta solo ve su fila de acceso');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.athlete_access), 0, 'coach B no ve atletas de A');

-- escribir lo ajeno

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 5, p_title => 'x')$q$, '42501', 'No autorizado', 'coach B no edita');
insert into tap (line) select throws_ok($q$select training.set_workout_visibility('10000000-0000-4000-8000-000000000001', 'private')$q$, '42501', 'No autorizado', 'coach B no cambia quién la ve');
insert into tap (line) select throws_ok($q$select training.set_workout_deleted('10000000-0000-4000-8000-000000000001', true)$q$, '42501', 'No autorizado', 'coach B no la borra');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 5, p_title => 'x')$q$, '42501', 'No autorizado', 'atleta no edita');
insert into tap (line) select throws_ok($q$select training.set_workout_visibility('10000000-0000-4000-8000-000000000001', 'private')$q$, '42501', 'No autorizado', 'atleta no cambia quién la ve');
insert into tap (line) select throws_ok($q$select training.set_workout_deleted('10000000-0000-4000-8000-000000000001', true)$q$, '42501', 'No autorizado', 'atleta no la borra');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 5, p_title => 'x')$q$, '42501', 'No autorizado', 'admin no edita');
insert into tap (line) select throws_ok($q$select training.set_workout_visibility('10000000-0000-4000-8000-000000000001', 'private')$q$, '42501', 'No autorizado', 'admin no cambia quién la ve');
insert into tap (line) select throws_ok($q$select training.set_workout_deleted('10000000-0000-4000-8000-000000000001', true)$q$, '42501', 'No autorizado', 'admin no la borra');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select training.copy_workout('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000050')$q$, 'P0002', null, 'B no copia la rutina');
insert into tap (line) select throws_ok($q$select training.copy_exercise((select v from kv where k = 'e')::uuid)$q$, 'P0002', null, 'B no copia el ejercicio');
insert into tap (line) select throws_ok($q$select training.create_workout('10000000-0000-4000-8000-000000000001')$q$, '22023', null, 'B no toma el id de A');
insert into tap (line) select lives_ok($q$select training.create_workout('10000000-0000-4000-8000-000000000080')$q$, 'B crea la suya');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000080', 1, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s"}]}]}', (select v from kv where k = 'e'))::jsonb)$q$, '22023', null, 'B no usa el ejercicio que vio');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select training.create_workout('10000000-0000-4000-8000-000000000060')$q$, '42501', 'No autorizado', 'atleta no crea');
insert into tap (line) select throws_ok($q$select training.copy_workout('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000050')$q$, '42501', 'No autorizado', 'atleta no copia');

-- directo e internas

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$insert into training.workouts (id, tenant_id, title, discipline_code) values (gen_random_uuid(), gen_random_uuid(), 'x', 'strength')$q$, '42501', null, 'cerrado: insert into training.workouts (id, tenant_id, title, discipline_code) ');
insert into tap (line) select throws_ok($q$update training.workouts set title = 'x'$q$, '42501', null, 'cerrado: update training.workouts set title = x');
insert into tap (line) select throws_ok($q$delete from training.workouts$q$, '42501', null, 'cerrado: delete from training.workouts');
insert into tap (line) select throws_ok($q$delete from training.workout_versions$q$, '42501', null, 'cerrado: delete from training.workout_versions');
insert into tap (line) select throws_ok($q$update training.entitlements set max_workouts = 999$q$, '42501', null, 'cerrado: update training.entitlements set max_workouts = 999');
insert into tap (line) select throws_ok($q$update training.athlete_access set status = 'active'$q$, '42501', null, 'cerrado: update training.athlete_access set status = active');
insert into tap (line) select throws_ok($q$select training.check_workout_limit(gen_random_uuid())$q$, '42501', null, 'cerrado: select training.check_workout_limit(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select * from training.resolve_content(gen_random_uuid(), '{}', '{}', '{}')$q$, '42501', null, 'cerrado: select * from training.resolve_content(gen_random_uuid(), {}, {}, {})');
insert into tap (line) select throws_ok($q$select training.valid_workout_content('{}')$q$, '42501', null, 'cerrado: select training.valid_workout_content({})');
insert into tap (line) select throws_ok($q$select training.purge_archived()$q$, '42501', null, 'cerrado: select training.purge_archived()');
insert into tap (line) select throws_ok($q$select training.on_relationship_changed(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'cerrado: select training.on_relationship_changed(gen_random_uuid(), x, null, {}');
insert into tap (line) select throws_ok($q$select training.on_coach_listing_changed(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'cerrado: select training.on_coach_listing_changed(gen_random_uuid(), x, null, {');

-- límite, borrar y recuperar
select training.create_workout('10000000-0000-4000-8000-000000000002');
select training.create_workout('10000000-0000-4000-8000-000000000003');
select training.create_workout('10000000-0000-4000-8000-000000000004');
select training.create_workout('10000000-0000-4000-8000-000000000005');
select training.create_workout('10000000-0000-4000-8000-000000000006');
select training.create_workout('10000000-0000-4000-8000-000000000007');
select training.create_workout('10000000-0000-4000-8000-000000000008');
select training.create_workout('10000000-0000-4000-8000-000000000009');
select training.create_workout('10000000-0000-4000-8000-000000000010');
insert into tap (line) select throws_ok($q$select training.create_workout('10000000-0000-4000-8000-000000000011')$q$, '54000', null, 'rutina 11 con límite de 10');
insert into tap (line) select throws_ok($q$select training.copy_workout('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000012')$q$, '54000', null, 'copiar con el límite lleno');
insert into tap (line) select lives_ok($q$select training.set_workout_deleted('10000000-0000-4000-8000-000000000002', true)$q$, 'borra una');
insert into tap (line) select lives_ok($q$select training.copy_workout('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000012')$q$, 'se liberó el lugar');
insert into tap (line) select is((select visibility from training.workouts where id = '10000000-0000-4000-8000-000000000012'), 'private', 'la copia nace privada');
insert into tap (line) select throws_ok($q$select training.set_workout_deleted('10000000-0000-4000-8000-000000000002', false)$q$, '54000', null, 'recuperar respeta el límite');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000002', 1, p_title => 'x')$q$, '22023', null, 'borrada no se edita');
insert into tap (line) select throws_ok($q$select training.set_workout_deleted('10000000-0000-4000-8000-000000000002', true)$q$, '22023', null, 'no se borra dos veces');
insert into tap (line) select lives_ok($q$select training.set_workout_deleted('10000000-0000-4000-8000-000000000001', true)$q$, 'borra la compartida');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 0, 'atleta deja de verla');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select training.set_workout_deleted('10000000-0000-4000-8000-000000000001', false)$q$, 'la recupera');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 1, 'el atleta la ve de nuevo');

select tests.act_as_postgres();
update training.entitlements set max_workouts = 2 where tenant_id = (select v from kv where k = 'ta')::uuid;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000003', 1, p_title => 'z')$q$, 'al bajar de plan sigue editando');
insert into tap (line) select throws_ok($q$select training.create_workout('10000000-0000-4000-8000-000000000013')$q$, '54000', null, 'al bajar de plan no crea');

-- limpieza a 30 días

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'e2', (select training.create_exercise('Sin uso', 'arms'))::text;

select tests.act_as_postgres();
update training.exercises set archived_at = now() - interval '31 days' where id in ((select v from kv where k = 'e')::uuid, (select v from kv where k = 'e2')::uuid);
update training.workouts set deleted_at = now() - interval '31 days' where id = '10000000-0000-4000-8000-000000000002';
update training.workouts set deleted_at = now() - interval '29 days' where id = '10000000-0000-4000-8000-000000000004';
select training.purge_archived();
insert into tap (line) select is((select concat_ws(',', (select count(*) from training.exercises where id = (select v from kv where k = 'e')::uuid), (select count(*) from training.exercises where id = (select v from kv where k = 'e2')::uuid), (select count(*) from training.workouts where id = '10000000-0000-4000-8000-000000000002'), (select count(*) from training.workouts where id = '10000000-0000-4000-8000-000000000004'))), '1,0,0,1', 'se queda lo que usa una rutina; se va lo vencido');

-- eventos y baja

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'cb', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select is((select roster.join_with_invite_code((select v from kv where k = 'cb'))), 'joined', 'F entra con B');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
insert into tap (line) select is((select status from training.athlete_access where tenant_id = (select v from kv where k = 'tb')::uuid), 'active', 'la relación llega a training');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select lives_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-0000000000d2')$q$, 'admin desactiva a B');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
insert into tap (line) select is((select status from training.athlete_access where tenant_id = (select v from kv where k = 'tb')::uuid), 'ended', 'la relación termina en training');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select training.create_workout('10000000-0000-4000-8000-000000000090')$q$, '42501', 'No autorizado', 'desactivado no crea');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000080')$q$, 'P0002', null, 'desactivado no abre');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from training.outbox where attempts > 0 and status <> 'done'), 0, 'ningún evento falló');

-- anon
select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select 1 from training.workouts$q$, '42501', null, 'anon: select 1 from training.workouts');
insert into tap (line) select throws_ok($q$select 1 from training.workout_versions$q$, '42501', null, 'anon: select 1 from training.workout_versions');
insert into tap (line) select throws_ok($q$select 1 from training.athlete_access$q$, '42501', null, 'anon: select 1 from training.athlete_access');
insert into tap (line) select throws_ok($q$select training.create_workout('10000000-0000-4000-8000-000000000001')$q$, '42501', null, 'anon: select training.create_workout(10000000-0000-4000-8000-000000000001)');
insert into tap (line) select throws_ok($q$select training.get_workout('10000000-0000-4000-8000-000000000001')$q$, '42501', null, 'anon: select training.get_workout(10000000-0000-4000-8000-000000000001)');
insert into tap (line) select throws_ok($q$select training.listed_tenants()$q$, '42501', null, 'anon: select training.listed_tenants()');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'training' and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no ejecuta nada');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'training' and c.relkind = 'r' and not c.relrowsecurity), 0, 'toda tabla tiene RLS');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
