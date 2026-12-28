-- Matriz de acceso de la migración 2 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(93);

select tests.act_as_postgres();
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000c1', 'c0@example.test'),
  ('00000000-0000-4000-8000-0000000000c2', 'c1@example.test'),
  ('00000000-0000-4000-8000-0000000000c3', 'c2@example.test'),
  ('00000000-0000-4000-8000-0000000000c4', 'c3@example.test'),
  ('00000000-0000-4000-8000-0000000000c5', 'c4@example.test'),
  ('00000000-0000-4000-8000-0000000000c6', 'c5@example.test');
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000c6', 'admin');
create temp table t (k text primary key, id uuid);
grant all on t to public;

select tests.act_as('00000000-0000-4000-8000-0000000000c1', '{"aal":"aal1"}');
insert into t select 'a', identity.become_coach();
insert into tap (line) select throws_ok($q$select coaching.update_my_coach_profile(p_bio => 'x')$q$, 'P0002', null, 'sin perfil todavía: aviso claro');

select tests.act_as('00000000-0000-4000-8000-0000000000c2', '{"aal":"aal1"}');
insert into t select 'b', identity.become_coach();

select tests.act_as_postgres();
select ops.dispatch_events();
insert into tap (line) select is((select count(*)::int from coaching.organizations o join coaching.coach_profiles p on p.tenant_id = o.id join coaching.coach_contacts c on c.tenant_id = o.id where o.id in ((select id from t where k = 'a'), (select id from t where k = 'b'))), 2, 'el evento crea negocio, perfil y contacto con el mismo tenant');
update identity.outbox set status = 'pending', attempts = 0 where event_type = 'CoachRoleGranted' and tenant_id = (select id from t where k = 'a');
select ops.dispatch_events();
insert into tap (line) select is((select status || '|' || (select count(*) from coaching.coach_profiles where tenant_id = (select id from t where k = 'a')) from identity.outbox where event_type = 'CoachRoleGranted' and tenant_id = (select id from t where k = 'a')), 'done|1', 'un evento repetido no duplica');
update coaching.coach_profiles set has_plan = true;
insert into coaching.athlete_access (tenant_id, athlete_user_id, status) values ((select id from t where k = 'a'), '00000000-0000-4000-8000-0000000000c3', 'active'), ((select id from t where k = 'a'), '00000000-0000-4000-8000-0000000000c4', 'frozen');

-- dueño

select tests.act_as('00000000-0000-4000-8000-0000000000c1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select coaching.update_my_organization('Ana Fit', 'America/Tijuana')$q$, 'coach edita su negocio');
insert into tap (line) select lives_ok($q$select coaching.update_my_coach_profile(p_slug => 'Prueba-Ana-Fit', p_brand_name => 'Ana Fit', p_specialties => array['strength'], p_social_links => '{"instagram":"https://instagram.com/ana"}')$q$, 'coach edita su perfil');
insert into tap (line) select lives_ok($q$select coaching.update_my_contact(p_contact_whatsapp => '+525512345678', p_contact_email => 'a@example.test', p_booking_url => 'https://cal.com/a', p_video_room_url => 'https://zoom.us/j/1')$q$, 'coach edita su contacto');
insert into tap (line) select is((select slug || '|' || listing_status from coaching.coach_profiles), 'prueba-ana-fit|unlisted', 'editar no lo lista');
insert into tap (line) select is((select contact_whatsapp from coaching.coach_contacts), '+525512345678', 'coach lee su contacto');
insert into tap (line) select is((select count(*)::int from coaching.athlete_access), 2, 'coach ve el acceso de sus atletas');
insert into tap (line) select throws_ok($q$select coaching.update_my_organization(p_timezone => 'X/Y')$q$, '22023', null, 'zona inválida');
insert into tap (line) select throws_ok($q$select coaching.update_my_coach_profile(p_social_links => '{"website":"javascript:alert(1)"}')$q$, '23514', null, 'enlace javascript negado');
insert into tap (line) select throws_ok($q$select coaching.update_my_coach_profile(p_social_links => '{"otra":"https://x.com/a"}')$q$, '23514', null, 'red desconocida negada');
insert into tap (line) select throws_ok($q$select coaching.update_my_contact(p_video_room_url => 'http://zoom.us/j/1')$q$, '23514', null, 'enlace sin https negado');
insert into tap (line) select throws_ok($q$select coaching.update_my_coach_profile(p_specialties => array['<b>'])$q$, '22023', null, 'especialidad inválida');
insert into tap (line) select throws_ok($q$update coaching.coach_profiles set listing_status = 'listed'$q$, '42501', null, 'coach no se lista directo');
insert into tap (line) select throws_ok($q$update coaching.coach_profiles set verified_at = now()$q$, '42501', null, 'coach no se verifica directo');
insert into tap (line) select throws_ok($q$insert into coaching.organizations (id, owner_user_id) values (gen_random_uuid(), auth.uid())$q$, '42501', null, 'no crea negocios');
insert into tap (line) select throws_ok($q$delete from coaching.organizations$q$, '42501', null, 'no borra negocios');
insert into tap (line) select throws_ok($q$update coaching.coach_contacts set contact_email = null$q$, '42501', null, 'contacto solo por RPC');
insert into tap (line) select throws_ok($q$insert into coaching.athlete_access (tenant_id, athlete_user_id, status) values (gen_random_uuid(), auth.uid(), 'active')$q$, '42501', null, 'no se inventa atletas');
insert into tap (line) select throws_ok($q$select 1 from coaching.outbox$q$, '42501', null, 'outbox cerrada');
insert into tap (line) select throws_ok($q$select 1 from coaching.inbox$q$, '42501', null, 'inbox cerrada');
insert into tap (line) select throws_ok($q$select ops.dispatch_events()$q$, '42501', null, 'dispatcher cerrado');
insert into tap (line) select throws_ok($q$select ops.purge_old_rows()$q$, '42501', null, 'purga cerrada');
insert into tap (line) select throws_ok($q$select coaching.on_user_deactivated(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'handler cerrado');
insert into tap (line) select throws_ok($q$select identity.my_tenant_id()$q$, '42501', null, 'my_tenant_id cerrada');
insert into tap (line) select throws_ok($q$select identity.is_user_active(auth.uid())$q$, '42501', null, 'is_user_active cerrada');
insert into tap (line) select throws_ok($q$select coaching.list_coach((select id from t where k = 'a'))$q$, '42501', 'No autorizado', 'coach no ejecuta list_coach');
insert into tap (line) select throws_ok($q$select coaching.unlist_coach((select id from t where k = 'a'))$q$, '42501', 'No autorizado', 'coach no ejecuta unlist_coach');
insert into tap (line) select throws_ok($q$select coaching.verify_coach((select id from t where k = 'a'))$q$, '42501', 'No autorizado', 'coach no ejecuta verify_coach');

-- otro tenant

select tests.act_as('00000000-0000-4000-8000-0000000000c2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.organizations where id = (select id from t where k = 'a')), 0, 'coach B no ve organizations de A');
insert into tap (line) select is((select count(*)::int from coaching.coach_profiles where tenant_id = (select id from t where k = 'a')), 0, 'coach B no ve coach_profiles de A');
insert into tap (line) select is((select count(*)::int from coaching.coach_contacts where tenant_id = (select id from t where k = 'a')), 0, 'coach B no ve coach_contacts de A');
insert into tap (line) select is((select count(*)::int from coaching.athlete_access where tenant_id = (select id from t where k = 'a')), 0, 'coach B no ve athlete_access de A');
insert into tap (line) select throws_ok($q$select coaching.update_my_coach_profile(p_slug => 'prueba-ana-fit')$q$, '23505', 'Ese enlace ya está ocupado', 'enlace ocupado');
insert into tap (line) select lives_ok($q$select coaching.update_my_coach_profile(p_bio => 'soy B')$q$, 'coach B edita lo suyo');
insert into tap (line) select is((select concat_ws('|', contact_whatsapp, contact_email, booking_url, video_room_url) from coaching.get_coach_contact((select id from t where k = 'a'))), null, 'coach B no recibe contacto de A');

select tests.act_as_postgres();
insert into tap (line) select is((select bio from coaching.coach_profiles where tenant_id = (select id from t where k = 'a')), null, 'la edición de B no tocó a A');

-- atletas y desconocidos, coach sin listar

select tests.act_as('00000000-0000-4000-8000-0000000000c3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.coach_profiles where tenant_id = (select id from t where k = 'a')), 1, 'athletes, atleta activo: perfil');
insert into tap (line) select is((select concat_ws('|', contact_whatsapp, contact_email, booking_url, video_room_url) from coaching.get_coach_contact((select id from t where k = 'a'))), '+525512345678|a@example.test|https://cal.com/a|https://zoom.us/j/1', 'athletes, atleta activo: contacto');
insert into tap (line) select is((select count(*)::int from coaching.coach_contacts), 0, 'athletes, atleta activo: tabla de contacto cerrada');
insert into tap (line) select is((select count(*)::int from coaching.athlete_access), 1, 'atleta ve solo su fila de acceso');

select tests.act_as('00000000-0000-4000-8000-0000000000c4', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.coach_profiles where tenant_id = (select id from t where k = 'a')), 0, 'athletes, congelado: perfil');
insert into tap (line) select is((select concat_ws('|', contact_whatsapp, contact_email, booking_url, video_room_url) from coaching.get_coach_contact((select id from t where k = 'a'))), null, 'athletes, congelado: contacto');
insert into tap (line) select is((select count(*)::int from coaching.coach_contacts), 0, 'athletes, congelado: tabla de contacto cerrada');

select tests.act_as('00000000-0000-4000-8000-0000000000c5', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.coach_profiles where tenant_id = (select id from t where k = 'a')), 0, 'athletes, desconocido: perfil');
insert into tap (line) select is((select concat_ws('|', contact_whatsapp, contact_email, booking_url, video_room_url) from coaching.get_coach_contact((select id from t where k = 'a'))), null, 'athletes, desconocido: contacto');
insert into tap (line) select is((select count(*)::int from coaching.coach_contacts), 0, 'athletes, desconocido: tabla de contacto cerrada');
insert into tap (line) select throws_ok($q$select coaching.update_my_coach_profile(p_bio => 'x')$q$, '42501', 'No autorizado', 'no coach: update_my_coach_profile');
insert into tap (line) select throws_ok($q$select coaching.update_my_contact(p_reply_hours => 'x')$q$, '42501', 'No autorizado', 'no coach: update_my_contact');
insert into tap (line) select throws_ok($q$select coaching.update_my_organization('x')$q$, '42501', 'No autorizado', 'no coach: update_my_organization');

select tests.act_as('00000000-0000-4000-8000-0000000000c1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select coaching.update_my_contact(p_contact_visibility => 'public')$q$, 'A abre su contacto');

select tests.act_as('00000000-0000-4000-8000-0000000000c5', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws('|', contact_whatsapp, contact_email, booking_url, video_room_url) from coaching.get_coach_contact((select id from t where k = 'a'))), null, 'public sin listar: desconocido no ve contacto');

-- admin

select tests.act_as('00000000-0000-4000-8000-0000000000c6', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.list_coach((select id from t where k = 'a'))$q$, '42501', 'No autorizado', 'admin sin 2FA no ejecuta list_coach');
insert into tap (line) select throws_ok($q$select coaching.unlist_coach((select id from t where k = 'a'))$q$, '42501', 'No autorizado', 'admin sin 2FA no ejecuta unlist_coach');
insert into tap (line) select throws_ok($q$select coaching.verify_coach((select id from t where k = 'a'))$q$, '42501', 'No autorizado', 'admin sin 2FA no ejecuta verify_coach');

select tests.act_as('00000000-0000-4000-8000-0000000000c6', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from coaching.coach_contacts where tenant_id in ((select id from t where k = 'a'), (select id from t where k = 'b'))), 2, 'admin ve contactos');
insert into tap (line) select throws_ok($q$select coaching.list_coach((select id from t where k = 'b'))$q$, '22023', null, 'no se lista un perfil incompleto');
insert into tap (line) select throws_ok($q$select coaching.unlist_coach((select id from t where k = 'a'))$q$, '22023', null, 'no se quita a quien no está listado');
insert into tap (line) select lives_ok($q$select coaching.list_coach((select id from t where k = 'a'))$q$, 'admin lista');
insert into tap (line) select throws_ok($q$select coaching.list_coach((select id from t where k = 'a'))$q$, '22023', null, 'no se lista dos veces');
insert into tap (line) select lives_ok($q$select coaching.verify_coach((select id from t where k = 'a'))$q$, 'admin verifica');
insert into tap (line) select throws_ok($q$select coaching.verify_coach((select id from t where k = 'a'))$q$, '22023', null, 'no se verifica dos veces');
insert into tap (line) select is((select count(*)::int from audit.log where table_name = 'coach_profiles' and entity_id = (select id from t where k = 'a')::text and actor_user_id = '00000000-0000-4000-8000-0000000000c6'), 2, 'la bitácora guarda quién listó y verificó');

-- coach listado

select tests.act_as('00000000-0000-4000-8000-0000000000c5', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.coach_profiles where tenant_id = (select id from t where k = 'a')), 1, 'public, desconocido sin videollamada: perfil');
insert into tap (line) select is((select concat_ws('|', contact_whatsapp, contact_email, booking_url, video_room_url) from coaching.get_coach_contact((select id from t where k = 'a'))), '+525512345678|a@example.test|https://cal.com/a', 'public, desconocido sin videollamada: contacto');
insert into tap (line) select is((select count(*)::int from coaching.coach_contacts), 0, 'public, desconocido sin videollamada: tabla de contacto cerrada');

select tests.act_as('00000000-0000-4000-8000-0000000000c3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.coach_profiles where tenant_id = (select id from t where k = 'a')), 1, 'public, atleta activo: perfil');
insert into tap (line) select is((select concat_ws('|', contact_whatsapp, contact_email, booking_url, video_room_url) from coaching.get_coach_contact((select id from t where k = 'a'))), '+525512345678|a@example.test|https://cal.com/a|https://zoom.us/j/1', 'public, atleta activo: contacto');
insert into tap (line) select is((select count(*)::int from coaching.coach_contacts), 0, 'public, atleta activo: tabla de contacto cerrada');

select tests.act_as('00000000-0000-4000-8000-0000000000c1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.update_my_coach_profile(p_brand_name => '')$q$, '22023', null, 'listado no borra su nombre');
insert into tap (line) select lives_ok($q$select coaching.update_my_contact(p_contact_visibility => 'nobody')$q$, 'A cierra su contacto');

select tests.act_as('00000000-0000-4000-8000-0000000000c3', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws('|', contact_whatsapp, contact_email, booking_url, video_room_url) from coaching.get_coach_contact((select id from t where k = 'a'))), 'https://zoom.us/j/1', 'nobody: atleta solo ve videollamada');

select tests.act_as('00000000-0000-4000-8000-0000000000c5', '{"aal":"aal1"}');
insert into tap (line) select is((select concat_ws('|', contact_whatsapp, contact_email, booking_url, video_room_url) from coaching.get_coach_contact((select id from t where k = 'a'))), null, 'nobody: desconocido no ve nada');

select tests.act_as_postgres();
insert into ops.rate_limits (key, window_start, hits) values ('coach_contact:00000000-0000-4000-8000-0000000000c5', to_timestamp(floor(extract(epoch from now()) / 3600) * 3600), 100)
on conflict (key, window_start) do update set hits = 100;

select tests.act_as('00000000-0000-4000-8000-0000000000c5', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select concat_ws('|', contact_whatsapp, contact_email, booking_url, video_room_url) from coaching.get_coach_contact((select id from t where k = 'a'))$q$, '54000', null, 'límite de consultas de contacto');

-- coach desactivado

select tests.act_as('00000000-0000-4000-8000-0000000000c6', '{"aal":"aal2"}');
select identity.deactivate_user('00000000-0000-4000-8000-0000000000c1');

select tests.act_as('00000000-0000-4000-8000-0000000000c1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select coaching.update_my_contact(p_reply_hours => 'x')$q$, '42501', 'No autorizado', 'desactivado no edita');
insert into tap (line) select throws_ok($q$select concat_ws('|', contact_whatsapp, contact_email, booking_url, video_room_url) from coaching.get_coach_contact((select id from t where k = 'a'))$q$, '42501', 'No autorizado', 'desactivado no consulta contactos');

select tests.act_as_postgres();
select ops.dispatch_events();
insert into tap (line) select is((select listing_status from coaching.coach_profiles where tenant_id = (select id from t where k = 'a')), 'unlisted', 'desactivado sale del directorio');

select tests.act_as('00000000-0000-4000-8000-0000000000c6', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select coaching.list_coach((select id from t where k = 'a'))$q$, '22023', null, 'no se lista a un desactivado');

-- dispatcher: fallos y purga

select tests.act_as_postgres();
insert into ops.event_handlers (event_type, consumer, handler_function) values ('PruebaFalla', 'coaching', 'no_existe');
insert into coaching.outbox (event_type, created_at) values ('PruebaFalla', now() - interval '1 day'), ('PruebaSinHandler', now() - interval '1 day');
select ops.dispatch_events() from generate_series(1, 6);
insert into tap (line) select is((select status || attempts from coaching.outbox where event_type = 'PruebaFalla'), 'dead5', 'cinco fallos: dead');
insert into tap (line) select is((select status || attempts from coaching.outbox where event_type = 'PruebaSinHandler'), 'pending0', 'sin handler: sigue pendiente');
update identity.outbox set processed_at = now() - interval '91 days' where tenant_id = (select id from t where k = 'a');
select ops.purge_old_rows();
insert into tap (line) select is((select count(*)::int from identity.outbox where tenant_id = (select id from t where k = 'a')), 0, 'purga lo entregado hace 91 días');
insert into tap (line) select is((select count(*)::int from coaching.outbox where event_type = 'PruebaFalla'), 1, 'purga conserva dead');
insert into tap (line) select is((select count(*)::int from cron.job where jobname in ('dispatch-events', 'purge-old-rows') and active), 2, 'tareas programadas');

-- anon
select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select 1 from coaching.organizations$q$, '42501', null, 'anon: 1 from coaching.organizations');
insert into tap (line) select throws_ok($q$select 1 from coaching.coach_profiles$q$, '42501', null, 'anon: 1 from coaching.coach_profiles');
insert into tap (line) select throws_ok($q$select 1 from coaching.coach_contacts$q$, '42501', null, 'anon: 1 from coaching.coach_contacts');
insert into tap (line) select throws_ok($q$select 1 from coaching.athlete_access$q$, '42501', null, 'anon: 1 from coaching.athlete_access');
insert into tap (line) select throws_ok($q$select * from coaching.get_coach_contact(gen_random_uuid())$q$, '42501', null, 'anon: * from coaching.get_coach_contact(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select coaching.update_my_contact()$q$, '42501', null, 'anon: coaching.update_my_contact()');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'coaching' and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no ejecuta nada en coaching');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'coaching' and c.relkind = 'r' and not c.relrowsecurity), 0, 'toda tabla tiene RLS');
insert into tap (line) select is((select count(*)::int from pg_policies where schemaname = 'coaching' and (cmd <> 'SELECT' or qual = 'true')), 0, 'sin policies de escritura ni abiertas');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
