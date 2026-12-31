-- Matriz de acceso de la migración 4 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(89);

select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'ta@example.test', '{"full_name":"UA"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'tb@example.test', '{"full_name":"UB"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'tc@example.test', '{"full_name":"UC"}'),
  ('00000000-0000-4000-8000-0000000000d4', 'td@example.test', '{"full_name":"UD"}'),
  ('00000000-0000-4000-8000-0000000000d5', 'te@example.test', '{"full_name":"UE"}'),
  ('00000000-0000-4000-8000-0000000000d6', 'tf@example.test', '{"full_name":"UF"}'),
  ('00000000-0000-4000-8000-0000000000d7', 'tg@example.test', '{"full_name":"UG"}'),
  ('00000000-0000-4000-8000-0000000000d8', 'th@example.test', '{"full_name":"UH"}'),
  ('00000000-0000-4000-8000-0000000000d9', 'tm@example.test', '{"full_name":"UM"}');
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000d9', 'admin');
create temp table kv (k text primary key, v text);
grant all on kv to public;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'ta', (select identity.become_coach())::text;
insert into tap (line) select throws_ok($q$select training.create_exercise('a','legs')$q$, 'P0002', null, 'sin preparar: aviso claro');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'tb', (select identity.become_coach())::text;

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
update roster.entitlements set plan_code = 'starter', max_athletes = 3;
update training.entitlements set plan_code = 'starter', max_workouts = 10;
insert into tap (line) select is((select concat_ws(',', (select count(*) from training.disciplines where tenant_id is null), (select count(*) from training.body_regions), (select count(*) from training.muscles), (select count(*) from training.exercise_groups), (select count(*) from training.workout_formats where code is not null))), '9,15,44,9,35', 'listas de Afondo cargadas');

-- admin

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select training.create_exercise('x','legs',p_for_afondo=>true)$q$, '42501', 'No autorizado', 'admin sin 2FA no crea de Afondo');
insert into tap (line) select throws_ok($q$select training.create_format('x','hybrid','free',p_for_afondo=>true)$q$, '42501', 'No autorizado', 'admin sin 2FA no crea formato de Afondo');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into kv select 'g', (select training.create_exercise('Prueba Afondo','legs','[{"code":"lats","role":"primary"}]',p_for_afondo=>true))::text;
insert into tap (line) select throws_ok($q$select training.create_exercise('x','legs')$q$, '42501', 'No autorizado', 'admin que no es coach no crea propios');
insert into kv select 'tab', (select id from training.workout_formats where code = 'tabata')::text;

-- coach A

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'e', (select training.create_exercise(' Curl ','arms','[{"code":"biceps_brachii","role":"primary"}]',array['Mancuernas'],'https://youtu.be/abc'))::text;
insert into kv select 'f', (select training.create_format('Mi Tabata','functional','intervals','{"rounds":6}'))::text;
insert into tap (line) select is((select name from training.exercises where tenant_id is not null), 'Curl', 'nombre limpio');
insert into tap (line) select throws_ok($q$select training.create_exercise('x','legs',p_for_afondo=>true)$q$, '42501', 'No autorizado', 'coach no crea de Afondo');
insert into tap (line) select throws_ok($q$select training.create_format('x','hybrid','free',p_for_afondo=>true)$q$, '42501', 'No autorizado', 'coach no crea formato de Afondo');
insert into tap (line) select throws_ok($q$select training.update_exercise((select v from kv where k = 'g')::uuid,'x')$q$, '42501', 'No autorizado', 'coach no edita ejercicio de Afondo');
insert into tap (line) select throws_ok($q$select training.set_exercise_archived((select v from kv where k = 'g')::uuid,true)$q$, '42501', 'No autorizado', 'coach no archiva ejercicio de Afondo');
insert into tap (line) select throws_ok($q$select training.update_format((select v from kv where k = 'tab')::uuid,'x')$q$, '42501', 'No autorizado', 'coach no edita formato de Afondo');
insert into tap (line) select throws_ok($q$select training.set_format_archived((select v from kv where k = 'tab')::uuid,true)$q$, '42501', 'No autorizado', 'coach no archiva formato de Afondo');
insert into tap (line) select throws_ok($q$select training.create_exercise('CURL','arms')$q$, '23505', null, 'nombre repetido');
insert into tap (line) select throws_ok($q$select training.create_exercise('v','arms',p_video_url=>'https://evil.com/a')$q$, '23514', null, 'video negado: https://evil.com/a');
insert into tap (line) select throws_ok($q$select training.create_exercise('v','arms',p_video_url=>'javascript:alert(1)')$q$, '23514', null, 'video negado: javascript:alert(1)');
insert into tap (line) select throws_ok($q$select training.create_exercise('v','arms',p_video_url=>'https://youtube.com.evil.com/watch?v=a')$q$, '23514', null, 'video negado: https://youtube.com.evil.com/watch?v=a');
insert into tap (line) select throws_ok($q$select training.update_exercise((select v from kv where k = 'e')::uuid,p_muscles=>'[{"code":"x","role":"primary"}]')$q$, '22023', null, 'músculos inválidos: [{"code":"x","role":"primary"}]');
insert into tap (line) select throws_ok($q$select training.update_exercise((select v from kv where k = 'e')::uuid,p_muscles=>'[{"code":"lats","role":"x"}]')$q$, '22023', null, 'músculos inválidos: [{"code":"lats","role":"x"}]');
insert into tap (line) select throws_ok($q$select training.update_exercise((select v from kv where k = 'e')::uuid,p_muscles=>'{}')$q$, '22023', null, 'músculos inválidos: {}');
insert into tap (line) select throws_ok($q$select training.create_format('z','hybrid','amrap','{"rounds":3}')$q$, '23514', null, 'parámetro ajeno al tipo');
insert into tap (line) select throws_ok($q$select training.create_format('z','hybrid','emom','{"rounds":"3"}')$q$, '23514', null, 'parámetro que no es número');
insert into kv select 'cp', (select training.copy_exercise((select v from kv where k = 'g')::uuid))::text;
insert into tap (line) select is((select count(*)::int from training.exercises e join training.exercise_muscles m on m.exercise_id = e.id where e.id = (select v from kv where k = 'cp')::uuid and e.source_exercise_id = (select v from kv where k = 'g')::uuid), 1, 'copia con músculos y origen');
insert into tap (line) select lives_ok($q$select training.set_format_in_use((select v from kv where k = 'tab')::uuid,false)$q$, 'coach oculta un formato');
insert into tap (line) select lives_ok($q$select training.set_use_afondo_library(false)$q$, 'coach apaga la biblioteca');

-- coach B

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.exercises where tenant_id is not null), 0, 'B no ve ejercicios de A');
insert into tap (line) select is((select count(*)::int from training.exercise_muscles where exercise_id = (select v from kv where k = 'e')::uuid), 0, 'B no ve músculos de A');
insert into tap (line) select is((select count(*)::int from training.workout_formats where tenant_id is not null), 0, 'B no ve formatos de A');
insert into tap (line) select is((select count(*)::int from training.hidden_formats), 0, 'B no ve lo que ocultó A');
insert into tap (line) select is((select string_agg(use_afondo_library::text, ',') from training.coaches), 'true', 'B solo ve su fila, sin cambios');
insert into tap (line) select throws_ok($q$select training.update_exercise((select v from kv where k = 'e')::uuid,'x')$q$, '42501', 'No autorizado', 'B no edita ejercicio de A');
insert into tap (line) select throws_ok($q$select training.set_exercise_archived((select v from kv where k = 'e')::uuid,true)$q$, '42501', 'No autorizado', 'B no archiva ejercicio de A');
insert into tap (line) select throws_ok($q$select training.update_format((select v from kv where k = 'f')::uuid,'x')$q$, '42501', 'No autorizado', 'B no edita formato de A');
insert into tap (line) select throws_ok($q$select training.set_format_archived((select v from kv where k = 'f')::uuid,true)$q$, '42501', 'No autorizado', 'B no archiva formato de A');
insert into tap (line) select throws_ok($q$select training.copy_exercise((select v from kv where k = 'e')::uuid)$q$, 'P0002', null, 'B no copia de A');
insert into tap (line) select throws_ok($q$select training.set_format_in_use((select v from kv where k = 'f')::uuid,false)$q$, 'P0002', null, 'B no toca formato de A');
insert into tap (line) select lives_ok($q$select training.create_exercise('Curl','arms')$q$, 'B puede usar el mismo nombre');

-- atleta

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.exercises where tenant_id is not null), 0, 'atleta no ve ejercicios de coaches');
insert into tap (line) select is((select count(*)::int from training.exercises where id = (select v from kv where k = 'g')::uuid), 1, 'atleta ve los de Afondo');
insert into tap (line) select throws_ok($q$select training.create_exercise('a','arms')$q$, '42501', 'No autorizado', 'atleta no crea ejercicio');
insert into tap (line) select throws_ok($q$select training.create_format('a','hybrid','free')$q$, '42501', 'No autorizado', 'atleta no crea formato');
insert into tap (line) select throws_ok($q$select training.copy_exercise((select v from kv where k = 'g')::uuid)$q$, '42501', 'No autorizado', 'atleta no copia');
insert into tap (line) select throws_ok($q$select training.set_format_in_use((select v from kv where k = 'tab')::uuid,false)$q$, '42501', 'No autorizado', 'atleta no elige formatos');
insert into tap (line) select throws_ok($q$select training.set_use_afondo_library(false)$q$, '42501', 'No autorizado', 'atleta no apaga la biblioteca');

-- escritura directa e internas

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$insert into training.exercises (name, group_code) values ('a', 'legs')$q$, '42501', null, 'cerrado: insert into training.exercises (name, group_code) values (a, legs)');
insert into tap (line) select throws_ok($q$update training.exercises set name = 'x'$q$, '42501', null, 'cerrado: update training.exercises set name = x');
insert into tap (line) select throws_ok($q$delete from training.exercises$q$, '42501', null, 'cerrado: delete from training.exercises');
insert into tap (line) select throws_ok($q$insert into training.exercise_muscles select * from training.exercise_muscles$q$, '42501', null, 'cerrado: insert into training.exercise_muscles select * from training.exercise_');
insert into tap (line) select throws_ok($q$update training.workout_formats set name = 'x'$q$, '42501', null, 'cerrado: update training.workout_formats set name = x');
insert into tap (line) select throws_ok($q$delete from training.hidden_formats$q$, '42501', null, 'cerrado: delete from training.hidden_formats');
insert into tap (line) select throws_ok($q$update training.coaches set use_afondo_library = true$q$, '42501', null, 'cerrado: update training.coaches set use_afondo_library = true');
insert into tap (line) select throws_ok($q$update training.muscles set name = 'x'$q$, '42501', null, 'cerrado: update training.muscles set name = x');
insert into tap (line) select throws_ok($q$update training.body_regions set name = 'x'$q$, '42501', null, 'cerrado: update training.body_regions set name = x');
insert into tap (line) select throws_ok($q$update training.exercise_groups set name = 'x'$q$, '42501', null, 'cerrado: update training.exercise_groups set name = x');
insert into tap (line) select throws_ok($q$update training.disciplines set name = 'x'$q$, '42501', null, 'cerrado: update training.disciplines set name = x');
insert into tap (line) select throws_ok($q$select 1 from training.outbox$q$, '42501', null, 'cerrado: select 1 from training.outbox');
insert into tap (line) select throws_ok($q$select 1 from training.inbox$q$, '42501', null, 'cerrado: select 1 from training.inbox');
insert into tap (line) select throws_ok($q$select training.creation_scope(true)$q$, '42501', null, 'cerrado: select training.creation_scope(true)');
insert into tap (line) select throws_ok($q$select training.can_edit(null)$q$, '42501', null, 'cerrado: select training.can_edit(null)');
insert into tap (line) select throws_ok($q$select training.check_exercise_limit(null)$q$, '42501', null, 'cerrado: select training.check_exercise_limit(null)');
insert into tap (line) select throws_ok($q$select training.purge_archived()$q$, '42501', null, 'cerrado: select training.purge_archived()');
insert into tap (line) select throws_ok($q$select training.set_exercise_muscles(gen_random_uuid(), '[]')$q$, '42501', null, 'cerrado: select training.set_exercise_muscles(gen_random_uuid(), [])');
insert into tap (line) select throws_ok($q$select training.on_coach_role_granted(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'cerrado: select training.on_coach_role_granted(gen_random_uuid(), x, null, {})');

-- archivar, topes y limpieza
insert into tap (line) select lives_ok($q$select training.set_exercise_archived((select v from kv where k = 'e')::uuid,true)$q$, 'archiva');
insert into tap (line) select throws_ok($q$select training.update_exercise((select v from kv where k = 'e')::uuid,'x')$q$, '22023', null, 'archivado no se edita');
insert into tap (line) select throws_ok($q$select training.set_exercise_archived((select v from kv where k = 'e')::uuid,true)$q$, '22023', null, 'no se archiva dos veces');

select tests.act_as_postgres();
insert into training.exercises (tenant_id, name, group_code) select (select v from kv where k = 'ta')::uuid, 'm' || g, 'legs' from generate_series(1, 499) g;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select training.create_exercise('extra','legs')$q$, '54000', null, 'tope de 500 al crear');
insert into tap (line) select throws_ok($q$select training.copy_exercise((select v from kv where k = 'g')::uuid,'extra')$q$, '54000', null, 'tope de 500 al copiar');
insert into tap (line) select throws_ok($q$select training.set_exercise_archived((select v from kv where k = 'e')::uuid,false)$q$, '54000', null, 'tope de 500 al recuperar');

select tests.act_as_postgres();
update training.exercises set archived_at = now() - interval '31 days' where id = (select v from kv where k = 'e')::uuid or id = (select v from kv where k = 'g')::uuid;
update training.exercises set archived_at = now() - interval '29 days' where name = 'm1' and tenant_id = (select v from kv where k = 'ta')::uuid;
select training.purge_archived();
insert into tap (line) select is((select count(*)::int from training.exercises where id = (select v from kv where k = 'e')::uuid), 0, 'a los 30 días se borra');
insert into tap (line) select is((select count(*)::int from training.exercises where name = 'm1' and tenant_id = (select v from kv where k = 'ta')::uuid), 1, 'antes de 30 días no');
insert into tap (line) select is((select count(*)::int from training.exercises where id = (select v from kv where k = 'g')::uuid), 1, 'lo de Afondo no se borra solo');
update training.exercises set archived_at = null where id = (select v from kv where k = 'g')::uuid;

-- admin contra coaches y bitácora

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from training.exercises where tenant_id is not null), 0, 'admin no ve ejercicios de coaches');
insert into tap (line) select throws_ok($q$select training.update_exercise((select v from kv where k = 'cp')::uuid,'x')$q$, '42501', 'No autorizado', 'admin no edita ejercicio de coach');
insert into tap (line) select lives_ok($q$select training.update_exercise((select v from kv where k = 'g')::uuid,p_technique_notes=>'x')$q$, 'admin edita lo de Afondo');
insert into tap (line) select lives_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-0000000000d1')$q$, 'admin desactiva a A');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select training.create_exercise('n','arms')$q$, '42501', 'No autorizado', 'desactivado no crea');
insert into tap (line) select throws_ok($q$select training.update_exercise((select v from kv where k = 'cp')::uuid,'x')$q$, '42501', 'No autorizado', 'desactivado no edita');
insert into tap (line) select throws_ok($q$select training.set_use_afondo_library(true)$q$, '42501', 'No autorizado', 'desactivado no cambia ajustes');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from audit.log where schema_name = 'training' and before ->> 'id' in ((select v from kv where k = 'e'), (select v from kv where k = 'cp'), (select v from kv where k = 'f'))), 0, 'la bitácora no guarda lo de coaches');
insert into tap (line) select is((select count(*) > 0 from audit.log where schema_name = 'training'), true, 'la bitácora guarda lo de Afondo');
insert into tap (line) select is((select count(*)::int from cron.job where jobname = 'purge-archived-catalog'), 1, 'una sola tarea de limpieza');

-- anon
select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select 1 from training.exercises$q$, '42501', null, 'anon: select 1 from training.exercises');
insert into tap (line) select throws_ok($q$select 1 from training.muscles$q$, '42501', null, 'anon: select 1 from training.muscles');
insert into tap (line) select throws_ok($q$select 1 from training.workout_formats$q$, '42501', null, 'anon: select 1 from training.workout_formats');
insert into tap (line) select throws_ok($q$select training.create_exercise('a','arms')$q$, '42501', null, 'anon: select training.create_exercise(a,arms)');
insert into tap (line) select throws_ok($q$select training.create_format('a','hybrid','free')$q$, '42501', null, 'anon: select training.create_format(a,hybrid,free)');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'training' and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no ejecuta nada');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'training' and c.relkind = 'r' and not c.relrowsecurity), 0, 'toda tabla tiene RLS');
insert into tap (line) select is((select string_agg(tablename, ',' order by tablename) from pg_policies where schemaname = 'training' and (cmd <> 'SELECT' or qual = 'true')), 'body_regions,exercise_groups,muscles', 'solo las listas son abiertas y nada se escribe');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
