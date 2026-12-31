-- Matriz de acceso de la migración 27 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(70);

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
insert into tap (line) select is((select (select count(*) from delivery.coaches where tenant_id::text in (select v from kv))::int * 10 + (select count(*) from delivery.athlete_access where tenant_id::text in (select v from kv))::int), 23, 'llegan coaches y atletas');

with g as (insert into training.exercises (name, group_code) values ('Global prueba', 'legs') returning id) insert into kv select 'g', id::text from g;

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'eb', (select training.create_exercise('De B', 'legs'))::text;
select training.create_workout('10000000-0000-4000-8000-000000000002');
select training.save_workout('10000000-0000-4000-8000-000000000002', 1, p_content => format('{"schema":1,"blocks":[{"key":"b1","name":"F","base_type":"sets","items":[{"key":"i1","type":"exercise","exercise_id":"%s"}]}]}', (select v from kv where k = 'eb'))::jsonb);

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'e', (select training.create_exercise('Curl', 'arms'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d2');
insert into kv select 'c9', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
select roster.join_with_invite_code((select v from kv where k = 'c9'));

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

-- escribir

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into tap (line) select lives_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'e')::uuid, '  Baja más lento  ')$q$, 'coach A escribe');
insert into tap (line) select lives_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'e')::uuid, 'Baja más lento')$q$, 'reintento');
insert into tap (line) select is((select count(*) from delivery.technique_notes)::text, '1', 'no se duplica');
insert into tap (line) select is((select body from delivery.technique_notes)::text, 'Baja más lento', 'sin espacios de más');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'e')::uuid, 'Otro')$q$, '22023', null, 'mismo id con otro texto');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 'e')::uuid, 'Baja más lento')$q$, '22023', null, 'mismo id con otro atleta');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'e')::uuid, '   ')$q$, '22023', null, 'vacío');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'e')::uuid, null)$q$, '22023', null, 'sin texto');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'e')::uuid, repeat('x', 501))$q$, '22023', null, 'más de 500 letras');
insert into tap (line) select lives_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 'e')::uuid, repeat('x', 500))$q$, '500 letras sí');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'eb')::uuid, 'x')$q$, 'P0002', null, 'ejercicio de otro coach');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000d3', gen_random_uuid(), 'x')$q$, 'P0002', null, 'ejercicio que no existe');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000d5', (select v from kv where k = 'e')::uuid, 'x')$q$, '42501', null, 'atleta de otro coach');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000d7', (select v from kv where k = 'e')::uuid, 'x')$q$, '42501', null, 'alguien que no es su atleta');

-- uno nuevo reemplaza al anterior
insert into tap (line) select lives_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000004', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'e')::uuid, 'Abre las rodillas')$q$, 'escribe otro');
insert into tap (line) select is((select count(*) from delivery.technique_notes where athlete_user_id = '00000000-0000-4000-8000-0000000000d3')::text, '2', 'el coach ve los dos');
insert into tap (line) select is((select count(*) from delivery.technique_notes where athlete_user_id = '00000000-0000-4000-8000-0000000000d3' and ended_at is null)::text, '1', 'uno solo vigente');

-- quién ve

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
insert into tap (line) select is((select string_agg(body, '|') from delivery.technique_notes)::text, 'Abre las rodillas', 'la atleta ve solo el vigente');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000005', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'e')::uuid, 'x')$q$, '42501', null, 'la atleta no escribe');
insert into tap (line) select throws_ok($q$select delivery.remove_technique_note('00000000-0000-4000-9000-000000000004')$q$, '42501', null, 'la atleta no lo quita');

select tests.act_as('00000000-0000-4000-8000-0000000000d4');
insert into tap (line) select is((select count(*) from delivery.technique_notes)::text, '1', 'otro atleta de A: solo el suyo');
insert into tap (line) select throws_ok($q$select delivery.remove_technique_note('00000000-0000-4000-9000-000000000004')$q$, '42501', null, 'otro atleta no lo quita');

select tests.act_as('00000000-0000-4000-8000-0000000000d5');
insert into tap (line) select is((select count(*) from delivery.technique_notes)::text, '0', 'atleta de B: nada');

select tests.act_as('00000000-0000-4000-8000-0000000000d2');
insert into tap (line) select is((select count(*) from delivery.technique_notes)::text, '0', 'coach B, que también la entrena: nada');
insert into tap (line) select throws_ok($q$select delivery.remove_technique_note('00000000-0000-4000-9000-000000000004')$q$, '42501', null, 'coach B no quita el de A');
insert into tap (line) select lives_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000006', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'eb')::uuid, 'Codos adentro')$q$, 'coach B escribe el suyo');
insert into tap (line) select is((select count(*) from delivery.technique_notes)::text, '1', 'coach B ve solo el suyo');

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into tap (line) select is((select count(*) from delivery.technique_notes where athlete_user_id = '00000000-0000-4000-8000-0000000000d3')::text, '2', 'coach A no ve el de B');

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
insert into tap (line) select is((select count(*) from delivery.technique_notes)::text, '2', 'la atleta ve los de sus dos coaches');

select tests.act_as('00000000-0000-4000-8000-0000000000d9');
insert into tap (line) select is((select count(*) from delivery.technique_notes)::text, '0', 'admin: nada');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000007', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'e')::uuid, 'x')$q$, '42501', null, 'admin no escribe');
insert into tap (line) select throws_ok($q$select delivery.remove_technique_note('00000000-0000-4000-9000-000000000004')$q$, '42501', null, 'admin no quita');

select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select count(*) from delivery.technique_notes$q$, '42501', null, 'sin sesión: no lee');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000007', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'e')::uuid, 'x')$q$, '42501', null, 'sin sesión: no escribe');
insert into tap (line) select throws_ok($q$select delivery.remove_technique_note('00000000-0000-4000-9000-000000000004')$q$, '42501', null, 'sin sesión: no quita');

-- directo y funciones internas

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into tap (line) select throws_ok($q$insert into delivery.technique_notes (id, tenant_id, athlete_user_id, exercise_id, exercise_name, body) select gen_random_uuid(), tenant_id, athlete_user_id, exercise_id, exercise_name, 'x' from delivery.technique_notes limit 1$q$, '42501', null, 'insert directo');
insert into tap (line) select throws_ok($q$update delivery.technique_notes set body = 'x'$q$, '42501', null, 'update directo');
insert into tap (line) select throws_ok($q$delete from delivery.technique_notes$q$, '42501', null, 'delete directo');
insert into tap (line) select throws_ok($q$select delivery.lock_my_active_athlete('00000000-0000-4000-8000-0000000000d3')$q$, '42501', null, 'función interna');
insert into tap (line) select throws_ok($q$select delivery.on_relationship_changed(gen_random_uuid(), 'x', gen_random_uuid(), '{}')$q$, '42501', null, 'handler de eventos');

-- quitar
insert into tap (line) select lives_ok($q$select delivery.remove_technique_note('00000000-0000-4000-9000-000000000004')$q$, 'coach A lo quita');
insert into tap (line) select lives_ok($q$select delivery.remove_technique_note('00000000-0000-4000-9000-000000000004')$q$, 'quitar dos veces no falla');
insert into tap (line) select lives_ok($q$select delivery.remove_technique_note('00000000-0000-4000-9000-000000000001')$q$, 'quitar uno viejo no cambia nada');
insert into tap (line) select is((select count(*) from delivery.technique_notes where athlete_user_id = '00000000-0000-4000-8000-0000000000d3' and ended_at is null)::text, '0', 'no regresa el anterior');
insert into tap (line) select is((select count(*) from delivery.technique_notes where athlete_user_id = '00000000-0000-4000-8000-0000000000d3')::text, '2', 'le quedan en su lista');
insert into tap (line) select throws_ok($q$select delivery.remove_technique_note('00000000-0000-4000-9000-000000000099')$q$, '42501', null, 'uno que no existe');

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
insert into tap (line) select is((select string_agg(body, '|') from delivery.technique_notes)::text, 'Codos adentro', 'la atleta ya no lo ve');

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into tap (line) select lives_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000008', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'g')::uuid, 'Pecho arriba')$q$, 'ejercicio de Afondo');

-- la bitácora y los eventos no llevan el texto

select tests.act_as_postgres();
insert into tap (line) select is((select count(*) from audit.log where coalesce(after, before)::text like '%Pecho arriba%')::text, '0', 'bitácora sin texto');
insert into tap (line) select is((select count(*) > 0 from audit.log where schema_name = 'delivery' and coalesce(after, before) ->> 'id' = '00000000-0000-4000-9000-000000000008')::text, 'true', 'bitácora sí registra el cambio');
insert into tap (line) select is((select count(*) from delivery.outbox where payload::text like '%Pecho arriba%')::text, '0', 'evento sin texto');
insert into tap (line) select is((select count(*) from delivery.outbox where event_type = 'TechniqueNoteSaved' and payload ->> 'note_id' = '00000000-0000-4000-9000-000000000001')::text, '1', 'un evento por apunte');

-- congelado
update delivery.athlete_access set status = 'frozen' where athlete_user_id = '00000000-0000-4000-8000-0000000000d4';

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000009', '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 'e')::uuid, 'x')$q$, '42501', null, 'a un congelado no se le escribe');
insert into tap (line) select throws_ok($q$select delivery.remove_technique_note('00000000-0000-4000-9000-000000000002')$q$, '42501', null, 'ni se le quita');
insert into tap (line) select is((select count(*) from delivery.technique_notes where athlete_user_id = '00000000-0000-4000-8000-0000000000d4')::text, '1', 'el coach los sigue viendo');

select tests.act_as('00000000-0000-4000-8000-0000000000d4');
insert into tap (line) select is((select count(*) from delivery.technique_notes)::text, '1', 'el congelado ve los suyos');

-- al terminar y al volver

select tests.act_as_postgres();
insert into kv select 'rel', id::text from roster.coaching_relationships where athlete_user_id = '00000000-0000-4000-8000-0000000000d3' and tenant_id::text = (select v from kv where k = 'ta');

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
insert into tap (line) select lives_ok($q$select roster.end_relationship((select v from kv where k = 'rel')::uuid)$q$, 'la atleta termina con A');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into tap (line) select is((select count(*) from delivery.technique_notes where athlete_user_id = '00000000-0000-4000-8000-0000000000d3')::text, '0', 'coach A ya no los ve');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000009', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'e')::uuid, 'x')$q$, '42501', null, 'coach A ya no escribe');
insert into tap (line) select throws_ok($q$select delivery.remove_technique_note('00000000-0000-4000-9000-000000000008')$q$, '42501', null, 'ni quita');
insert into kv select 'c10', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
insert into tap (line) select is((select string_agg(body, '|' order by body) from delivery.technique_notes)::text, 'Codos adentro|Pecho arriba', 'la atleta conserva los vigentes');
select roster.join_with_invite_code((select v from kv where k = 'c10'));

select tests.act_as_postgres();
insert into tap (line) select is((select count(*) from delivery.technique_notes where athlete_user_id = '00000000-0000-4000-8000-0000000000d3')::text, '2', 'los reemplazados se borran');
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into tap (line) select is((select count(*) from delivery.technique_notes where athlete_user_id = '00000000-0000-4000-8000-0000000000d3')::text, '0', 'si vuelve, no regresan al coach');
insert into tap (line) select lives_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000009', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'g')::uuid, 'Pecho arriba y abajo')$q$, 'escribe de nuevo');

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
insert into tap (line) select is((select count(*) from delivery.technique_notes where body like 'Pecho%')::text, '1', 'la atleta ve solo el nuevo');

-- desactivados

select tests.act_as_postgres();
update identity.profiles set status = 'deactivated' where user_id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d3');

select tests.act_as('00000000-0000-4000-8000-0000000000d1');
insert into tap (line) select is((select count(*) from delivery.technique_notes)::text, '0', 'coach desactivado no ve');
insert into tap (line) select throws_ok($q$select delivery.save_technique_note('00000000-0000-4000-9000-000000000010', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 'e')::uuid, 'x')$q$, '42501', null, 'coach desactivado no escribe');
insert into tap (line) select throws_ok($q$select delivery.remove_technique_note('00000000-0000-4000-9000-000000000009')$q$, '42501', null, 'ni quita');

select tests.act_as('00000000-0000-4000-8000-0000000000d3');
insert into tap (line) select is((select count(*) from delivery.technique_notes)::text, '0', 'atleta desactivada no ve');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
