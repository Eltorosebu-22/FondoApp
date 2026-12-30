-- Matriz de acceso de la migración 19 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(55);

select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'td1@example.test', '{"full_name":"T1"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'td2@example.test', '{"full_name":"T2"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'td3@example.test', '{"full_name":"T3"}'),
  ('00000000-0000-4000-8000-0000000000d4', 'td4@example.test', '{"full_name":"T4"}'),
  ('00000000-0000-4000-8000-0000000000d9', 'td9@example.test', '{"full_name":"T9"}');
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000d9', 'admin');
create temp table kv (k text primary key, v text);
grant all on kv to public;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'ta', (select identity.become_coach())::text;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'tb', (select identity.become_coach())::text;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into kv select 'tc', (select identity.become_coach())::text;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
update training.entitlements set plan_code = 'starter', max_workouts = null where tenant_id in (select v::uuid from kv);
insert into training.athlete_access (tenant_id, athlete_user_id, status, version) select v::uuid, '00000000-0000-4000-8000-0000000000d3', 'active', 1 from kv where k = 'ta';
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.disciplines), 9, 'nueve tipos de Afondo');
insert into kv select 'own', training.create_discipline('  Calistenia   con lastre ');
insert into tap (line) select is((select name from training.disciplines where code = (select v from kv where k = 'own')), 'Calistenia con lastre', 'coach crea el suyo, sin espacios de mas');
insert into tap (line) select is((select training.create_discipline('CALISTENIA CON LASTRE')), (select v from kv where k = 'own'), 'repetir el nombre no lo duplica');
insert into tap (line) select is((select training.create_discipline('fuerza')), 'strength', 'un nombre de Afondo usa el de Afondo');
insert into tap (line) select throws_ok($q$select training.create_discipline('x')$q$, '22023', null, 'nombre muy corto');
insert into tap (line) select throws_ok($q$select training.create_discipline(null)$q$, '22023', null, 'sin nombre');
insert into tap (line) select throws_ok($q$select training.create_discipline(repeat('a', 31))$q$, '22023', null, 'nombre muy largo');
insert into tap (line) select lives_ok($q$select training.create_workout('70000000-0000-4000-8000-000000000001', 'Barra', (select v from kv where k = 'own'))$q$, 'crea una rutina con su tipo');
insert into tap (line) select is((select training.get_workout('70000000-0000-4000-8000-000000000001') #>> '{workout,discipline_name}'), 'Calistenia con lastre', 'la rutina trae el nombre');
insert into tap (line) select throws_ok($q$select training.create_workout('70000000-0000-4000-8000-000000000002', 'Mala', 'no_existe')$q$, '22023', null, 'tipo inventado');
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.disciplines), 9, 'coach_b no ve los tipos de coach_a');
insert into tap (line) select throws_ok($q$select training.create_workout('70000000-0000-4000-8000-000000000003', 'Ajena', (select v from kv where k = 'own'))$q$, '22023', null, 'coach_b no usa el tipo de coach_a al crear');
insert into tap (line) select lives_ok($q$select training.create_workout('70000000-0000-4000-8000-000000000004', 'Suya', 'power')$q$, 'coach_b usa uno de Afondo');
insert into tap (line) select throws_ok($q$select training.save_workout('70000000-0000-4000-8000-000000000004', 1, p_discipline_code => (select v from kv where k = 'own'))$q$, '22023', null, 'ni al guardar');
insert into tap (line) select throws_ok($q$select training.rename_discipline((select v from kv where k = 'own'), 'Robado')$q$, '42501', null, 'coach_b no le cambia el nombre');
insert into tap (line) select throws_ok($q$select training.set_discipline_in_use((select v from kv where k = 'own'), false)$q$, 'P0002', null, 'coach_b no lo oculta');
insert into tap (line) select is((select training.create_discipline('Calistenia con lastre') <> (select v from kv where k = 'own')), true, 'coach_b crea el suyo con el mismo nombre');
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select training.rename_discipline('strength', 'Mia')$q$, '42501', null, 'nadie renombra los de Afondo');
insert into tap (line) select throws_ok($q$select training.rename_discipline((select v from kv where k = 'own'), 'potencia')$q$, '23505', null, 'no repite un nombre de Afondo');
insert into tap (line) select lives_ok($q$select training.rename_discipline((select v from kv where k = 'own'), 'Barras')$q$, 'renombra el suyo');
insert into tap (line) select is((select training.get_workout('70000000-0000-4000-8000-000000000001') #>> '{workout,discipline_name}'), 'Barras', 'su rutina toma el nombre nuevo');
insert into tap (line) select lives_ok($q$select training.set_discipline_in_use('running', false)$q$, 'oculta uno de Afondo');
insert into tap (line) select lives_ok($q$select training.set_discipline_in_use('running', false)$q$, 'ocultar dos veces no falla');
insert into tap (line) select is((select string_agg(discipline_code, ',') from training.hidden_disciplines), 'running', 'queda oculto');
insert into tap (line) select lives_ok($q$select training.create_workout('70000000-0000-4000-8000-000000000005', 'Carrera', 'running')$q$, 'oculto no es prohibido: sus rutinas siguen');
insert into tap (line) select throws_ok($q$select training.set_discipline_in_use('running', null)$q$, '22023', null, 'valor vacio');
insert into tap (line) select is((select training.create_discipline('Carrera')), 'running', 'pedirlo por nombre lo vuelve a mostrar');
insert into tap (line) select is((select count(*)::int from training.hidden_disciplines), 0, 'ya no esta oculto');
select training.set_discipline_in_use(code, false) from training.disciplines where code <> 'strength';
insert into tap (line) select throws_ok($q$select training.set_discipline_in_use('strength', false)$q$, '22023', null, 'siempre queda uno');
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.hidden_disciplines), 0, 'coach_b no ve lo que oculto coach_a');
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.disciplines), 9, 'atleta no ve los tipos propios de su coach');
insert into tap (line) select is((select count(*)::int from training.hidden_disciplines), 0, 'atleta no ve lo oculto');
insert into tap (line) select throws_ok($q$select training.create_discipline('Mio')$q$, '42501', null, 'atleta no crea');
insert into tap (line) select throws_ok($q$select training.rename_discipline((select v from kv where k = 'own'), 'Mio')$q$, '42501', null, 'atleta no renombra');
insert into tap (line) select throws_ok($q$select training.set_discipline_in_use('strength', false)$q$, '42501', null, 'atleta no oculta');
select tests.act_as_postgres();
insert into training.workouts (id, tenant_id, title, discipline_code, content, visibility) select '70000000-0000-4000-8000-000000000006', v::uuid, 'Con bloque', (select v from kv where k = 'own'), '{"schema":1,"blocks":[{"key":"b1","name":"Uno","base_type":"free","items":[{"key":"i1","type":"transition","duration_ms":60000}]}]}', 'athletes' from kv where k = 'ta';
insert into tap (line) select is((select (training.workout_snapshot((select v::uuid from kv where k = 'ta'), '70000000-0000-4000-8000-000000000006')).data ->> 'discipline_name'), 'Barras', 'la copia para el atleta lleva el nombre');
insert into tap (line) select throws_ok($q$update training.workouts set tenant_id = tenant_id, discipline_code = (select v from kv where k = 'own') where id = '70000000-0000-4000-8000-000000000004'$q$, '22023', null, 'la base lo impide aunque no pase por la app');
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select training.get_workout('70000000-0000-4000-8000-000000000006') #>> '{workout,discipline_name}'), 'Barras', 'el atleta lee el nombre dentro de su rutina');
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select training.create_discipline('Admin')$q$, '42501', null, 'admin sin perfil de coach no crea');
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$insert into training.disciplines (code, name, position) values ('x', 'x', 1)$q$, '42501', null, 'cerrado: insert into training.disciplines (code, name, position) values (x, x, 1)');
insert into tap (line) select throws_ok($q$update training.disciplines set name = 'x'$q$, '42501', null, 'cerrado: update training.disciplines set name = x');
insert into tap (line) select throws_ok($q$delete from training.disciplines$q$, '42501', null, 'cerrado: delete from training.disciplines');
insert into tap (line) select throws_ok($q$insert into training.hidden_disciplines select tenant_id, 'power' from training.coaches$q$, '42501', null, 'cerrado: insert into training.hidden_disciplines select tenant_id, power from training.coaches');
insert into tap (line) select throws_ok($q$delete from training.hidden_disciplines$q$, '42501', null, 'cerrado: delete from training.hidden_disciplines');
insert into tap (line) select throws_ok($q$select training.discipline_name('strength')$q$, '42501', null, 'cerrado: select training.discipline_name(strength)');
insert into tap (line) select throws_ok($q$select training.clean_discipline_name('ab')$q$, '42501', null, 'cerrado: select training.clean_discipline_name(ab)');
select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select * from training.disciplines$q$, '42501', null, 'anonimo: select * from training.disciplines');
insert into tap (line) select throws_ok($q$select * from training.hidden_disciplines$q$, '42501', null, 'anonimo: select * from training.hidden_disciplines');
insert into tap (line) select throws_ok($q$select training.create_discipline('Mio')$q$, '42501', null, 'anonimo: select training.create_discipline(Mio)');
insert into tap (line) select throws_ok($q$select training.set_discipline_in_use('strength', false)$q$, '42501', null, 'anonimo: select training.set_discipline_in_use(strength, false)');
insert into tap (line) select throws_ok($q$select training.rename_discipline('strength', 'x')$q$, '42501', null, 'anonimo: select training.rename_discipline(strength, x)');
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
select training.create_discipline('Tipo ' || i) from generate_series(1, 30) i;
insert into tap (line) select throws_ok($q$select training.create_discipline('Tipo 31')$q$, '54000', null, 'hasta 30 propios');
insert into tap (line) select is((select training.create_discipline('tipo 7') is not null), true, 'con el cupo lleno, repetir uno si sirve');
select tests.act_as_postgres();
insert into tap (line) select lives_ok($q$delete from training.coaches where tenant_id = (select v::uuid from kv where k = 'ta')$q$, 'borrar un coach se lleva sus tipos y rutinas');
insert into tap (line) select is((select count(*)::int from training.disciplines where tenant_id = (select v::uuid from kv where k = 'ta')), 0, 'sin restos');

insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
