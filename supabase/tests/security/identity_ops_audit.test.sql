-- Matriz de acceso de la migración 1 (docs/security/access-matrix.md).
-- Todo corre en una transacción con rollback: no deja datos.
-- Los resultados se juntan en `tap` para poder correrlo también desde el editor SQL.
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
insert into tap (line) select plan(71);

select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-00000000000a', 'coach-a@example.test', '{"full_name":"  Coach A  ","role":"admin","roles":["admin"]}'),
  ('00000000-0000-4000-8000-00000000000b', 'coach-b@example.test', '{"name":"Coach B"}'),
  ('00000000-0000-4000-8000-00000000000c', 'atleta@example.test', '{}'),
  ('00000000-0000-4000-8000-00000000000d', 'off@example.test', null),
  ('00000000-0000-4000-8000-00000000000e', 'admin@example.test', '{"full_name":"Admin"}');
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-00000000000e', 'admin');

insert into tap (line) select is((select count(*)::int from identity.profiles where user_id in ('00000000-0000-4000-8000-00000000000a','00000000-0000-4000-8000-00000000000b','00000000-0000-4000-8000-00000000000c','00000000-0000-4000-8000-00000000000d','00000000-0000-4000-8000-00000000000e')), 5, 'el registro crea el perfil');
insert into tap (line) select is((select string_agg(role, ',') from identity.user_roles where user_id = '00000000-0000-4000-8000-00000000000a'), 'athlete', 'los metadatos del registro no dan admin');
insert into tap (line) select is((select full_name from identity.profiles where user_id = '00000000-0000-4000-8000-00000000000a'), 'Coach A', 'el nombre se limpia');

-- anon: nada
select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select 1 from identity.profiles$q$, '42501', null, 'anon: 1 from identity.profiles');
insert into tap (line) select throws_ok($q$select 1 from identity.user_roles$q$, '42501', null, 'anon: 1 from identity.user_roles');
insert into tap (line) select throws_ok($q$select 1 from identity.outbox$q$, '42501', null, 'anon: 1 from identity.outbox');
insert into tap (line) select throws_ok($q$select 1 from audit.log$q$, '42501', null, 'anon: 1 from audit.log');
insert into tap (line) select throws_ok($q$select 1 from ops.app_versions$q$, '42501', null, 'anon: 1 from ops.app_versions');
insert into tap (line) select throws_ok($q$select identity.become_coach()$q$, '42501', null, 'anon: identity.become_coach()');
insert into tap (line) select throws_ok($q$select identity.update_my_profile()$q$, '42501', null, 'anon: identity.update_my_profile()');
insert into tap (line) select throws_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-00000000000a')$q$, '42501', null, 'anon: identity.deactivate_user(00000000-0000-4000-8000-00000000000a)');
insert into tap (line) select throws_ok($q$select * from public.get_app_version('ios')$q$, '42501', null, 'anon: * from public.get_app_version(ios)');
insert into tap (line) select throws_ok($q$select public.set_app_version('ios','1.0.0','1.0.0')$q$, '42501', null, 'anon: public.set_app_version(ios,1.0.0,1.0.0)');

-- atleta

select tests.act_as('00000000-0000-4000-8000-00000000000c', '{"roles":["athlete","admin"],"tenant_id":null,"aal":"aal2"}');
insert into tap (line) select is((select string_agg(user_id::text, ',') from identity.profiles), '00000000-0000-4000-8000-00000000000c', 'atleta ve solo su perfil, aunque su token diga admin');
insert into tap (line) select is((select count(*)::int from identity.user_roles), 1, 'atleta ve solo sus roles');
insert into tap (line) select is((select count(*)::int from audit.log), 0, 'atleta no ve la bitácora');
insert into tap (line) select throws_ok($q$insert into identity.user_roles (user_id, role) values (auth.uid(), 'admin')$q$, '42501', null, 'directo negado: insert into identity.user_roles #16');
insert into tap (line) select throws_ok($q$update identity.user_roles set role = 'admin'$q$, '42501', null, 'directo negado: update identity.user_roles set role = admin #17');
insert into tap (line) select throws_ok($q$delete from identity.user_roles$q$, '42501', null, 'directo negado: delete from identity.user_roles #18');
insert into tap (line) select throws_ok($q$insert into identity.profiles (user_id) values (gen_random_uuid())$q$, '42501', null, 'directo negado: insert into identity.profiles #19');
insert into tap (line) select throws_ok($q$update identity.profiles set status = 'active'$q$, '42501', null, 'directo negado: update identity.profiles set status = active #20');
insert into tap (line) select throws_ok($q$delete from identity.profiles$q$, '42501', null, 'directo negado: delete from identity.profiles #21');
insert into tap (line) select throws_ok($q$select 1 from identity.outbox$q$, '42501', null, 'directo negado: select 1 from identity.outbox #22');
insert into tap (line) select throws_ok($q$insert into identity.outbox (event_type) values ('X')$q$, '42501', null, 'directo negado: insert into identity.outbox #23');
insert into tap (line) select throws_ok($q$insert into audit.log (schema_name, table_name, action, entity_id) values ('a','a','insert','a')$q$, '42501', null, 'directo negado: insert into audit.log #24');
insert into tap (line) select throws_ok($q$delete from audit.log$q$, '42501', null, 'directo negado: delete from audit.log #25');
insert into tap (line) select throws_ok($q$select 1 from ops.rate_limits$q$, '42501', null, 'directo negado: select 1 from ops.rate_limits #26');
insert into tap (line) select throws_ok($q$select 1 from ops.event_handlers$q$, '42501', null, 'directo negado: select 1 from ops.event_handlers #27');
insert into tap (line) select throws_ok($q$insert into ops.app_versions (platform, min_version, latest_version) values ('ios','1.0.0','1.0.0')$q$, '42501', null, 'directo negado: insert into ops.app_versions #28');
insert into tap (line) select throws_ok($q$select ops.check_rate_limit('k', 1, 60)$q$, '42501', null, 'directo negado: select ops.check_rate_limit #29');
insert into tap (line) select throws_ok($q$select identity.custom_access_token_hook('{}')$q$, '42501', null, 'directo negado: select identity.custom_access_token_hook #30');
insert into tap (line) select throws_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-00000000000a')$q$, '42501', 'No autorizado', 'atleta no desactiva');
insert into tap (line) select throws_ok($q$select public.set_app_version('ios','1.0.0','1.0.0')$q$, '42501', 'No autorizado', 'atleta no cambia la versión');
insert into tap (line) select lives_ok($q$select identity.update_my_profile(p_full_name => ' Atleta ', p_city => 'CDMX', p_contact_whatsapp => '+525512345678')$q$, 'atleta edita su perfil');
insert into tap (line) select is((select full_name || '|' || city || '|' || contact_whatsapp from identity.profiles), 'Atleta|CDMX|+525512345678', 'el perfil queda guardado');
insert into tap (line) select throws_ok($q$select identity.update_my_profile(p_timezone => 'X/Y')$q$, '22023', null, 'zona horaria inválida');
insert into tap (line) select throws_ok($q$select identity.update_my_profile(p_full_name => ' ')$q$, '22023', null, 'nombre vacío');
insert into tap (line) select throws_ok($q$select identity.update_my_profile(p_contact_whatsapp => '55')$q$, '23514', null, 'WhatsApp inválido');

-- coaches de dos tenants

select tests.act_as('00000000-0000-4000-8000-00000000000a', '{}');
insert into tap (line) select lives_ok('select identity.become_coach()', 'A se vuelve coach');
insert into tap (line) select is((select identity.become_coach()), (select tenant_id from identity.user_roles where user_id = '00000000-0000-4000-8000-00000000000a' and role = 'coach'), 'repetir devuelve el mismo tenant');

select tests.act_as('00000000-0000-4000-8000-00000000000b', '{}');
insert into tap (line) select lives_ok('select identity.become_coach()', 'B se vuelve coach');
insert into tap (line) select is((select count(*)::int from identity.profiles where user_id <> '00000000-0000-4000-8000-00000000000b'), 0, 'coach B no ve perfiles de otros');
insert into tap (line) select is((select count(*)::int from identity.user_roles where user_id <> '00000000-0000-4000-8000-00000000000b'), 0, 'coach B no ve roles ni tenant de otros');
insert into tap (line) select throws_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-00000000000a')$q$, '42501', 'No autorizado', 'coach no desactiva');

select tests.act_as_postgres();
insert into tap (line) select is((select count(distinct tenant_id)::int from identity.user_roles where user_id in ('00000000-0000-4000-8000-00000000000a','00000000-0000-4000-8000-00000000000b')), 2, 'cada coach tiene su tenant');
insert into tap (line) select is((select count(*)::int from identity.outbox where event_type = 'CoachRoleGranted' and payload ->> 'user_id' = '00000000-0000-4000-8000-00000000000a'), 1, 'un solo evento aunque se repita');
insert into tap (line) select is((select identity.custom_access_token_hook('{"user_id":"00000000-0000-4000-8000-00000000000a","claims":{"sub":"x"}}') -> 'claims'), (select jsonb_build_object('sub','x','roles',jsonb_build_array('athlete','coach'),'tenant_id',tenant_id) from identity.user_roles where user_id = '00000000-0000-4000-8000-00000000000a' and role = 'coach'), 'el token lleva roles y tenant, y conserva lo demás');

-- admin sin y con segundo factor

select tests.act_as('00000000-0000-4000-8000-00000000000e', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from identity.profiles), 1, 'admin sin 2FA ve solo lo suyo');
insert into tap (line) select is((select count(*)::int from audit.log), 0, 'admin sin 2FA no ve la bitácora');
insert into tap (line) select throws_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-00000000000d')$q$, '42501', 'No autorizado', 'admin sin 2FA no desactiva');
insert into tap (line) select throws_ok($q$select public.set_app_version('ios','1.0.0','1.0.0')$q$, '42501', 'No autorizado', 'admin sin 2FA no cambia la versión');

select tests.act_as('00000000-0000-4000-8000-00000000000e', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from identity.profiles where user_id in ('00000000-0000-4000-8000-00000000000a','00000000-0000-4000-8000-00000000000b','00000000-0000-4000-8000-00000000000c','00000000-0000-4000-8000-00000000000d','00000000-0000-4000-8000-00000000000e')), 5, 'admin con 2FA ve todos');
insert into tap (line) select throws_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-00000000000e')$q$, '22023', null, 'admin no se desactiva a sí mismo');
insert into tap (line) select lives_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-00000000000d')$q$, 'admin desactiva');
insert into tap (line) select throws_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-00000000000d')$q$, '22023', null, 'no se desactiva dos veces');
insert into tap (line) select is((select actor_user_id::text || (after ->> 'status') from audit.log where table_name = 'profiles' and entity_id = '00000000-0000-4000-8000-00000000000d'), '00000000-0000-4000-8000-00000000000edeactivated', 'la bitácora guarda quién y qué');
insert into tap (line) select is((select count(*)::int from audit.log where table_name = 'profiles' and (after ? 'full_name' or after ? 'contact_whatsapp')), 0, 'la bitácora no guarda datos personales');
insert into tap (line) select throws_ok($q$delete from audit.log$q$, '42501', null, 'admin no borra la bitácora');
insert into tap (line) select lives_ok($q$select public.set_app_version('ios','1.9.0','1.10.0')$q$, 'admin cambia la versión');
insert into tap (line) select throws_ok($q$select public.set_app_version('ios','2.0.0','1.10.0')$q$, '22023', null, 'mínima mayor que la última');

-- desactivado con token vigente

select tests.act_as('00000000-0000-4000-8000-00000000000d', '{}');
insert into tap (line) select throws_ok($q$select identity.update_my_profile(p_city => 'x')$q$, '42501', 'No autorizado', 'desactivado no edita');
insert into tap (line) select throws_ok($q$select identity.become_coach()$q$, '42501', 'No autorizado', 'desactivado no se vuelve coach');
insert into tap (line) select is((select min_version from public.get_app_version('ios')), '1.9.0', 'cualquier sesión lee la versión');

select tests.act_as_postgres();
insert into tap (line) select is((select identity.custom_access_token_hook('{"user_id":"00000000-0000-4000-8000-00000000000d","claims":{}}') #> '{claims,roles}'), '[]'::jsonb, 'token de desactivado sin roles');

-- rate limit y permisos estructurales
insert into tap (line) select is((select ops.check_rate_limit('test:k', 1, 86400)), true, 'dentro del límite');
insert into tap (line) select is((select ops.check_rate_limit('test:k', 1, 86400)), false, 'fuera del límite');
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('identity','ops','audit','public') and has_function_privilege('anon', p.oid, 'execute') and p.oid <> 'public.get_public_prices()'::regprocedure), 0, 'anon no ejecuta ninguna función, salvo la de precios (ADR-057)');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('identity','ops','audit','public') and c.relkind in ('r','p') and not c.relrowsecurity), 0, 'toda tabla tiene RLS');
insert into tap (line) select is((select count(*)::int from pg_policies where schemaname in ('identity','ops','audit','public') and cmd <> 'SELECT'), 0, 'ninguna policy de escritura');
insert into tap (line) select is((select has_function_privilege('supabase_auth_admin','identity.custom_access_token_hook(jsonb)','execute') and has_schema_privilege('supabase_auth_admin','identity','usage') and has_table_privilege('supabase_auth_admin','identity.user_roles','select') and has_column_privilege('supabase_auth_admin','identity.profiles','status','select')), true, 'Auth puede armar el token');
insert into tap (line) select is((select has_column_privilege('supabase_auth_admin','identity.profiles','contact_whatsapp','select')), false, 'Auth no lee el WhatsApp');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
