-- Matriz de acceso de la migración 3 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(108);

select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'ra@example.test', '{"full_name":"UA"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'rb@example.test', '{"full_name":"UB"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'rc@example.test', '{"full_name":"UC"}'),
  ('00000000-0000-4000-8000-0000000000d4', 'rd@example.test', '{"full_name":"UD"}'),
  ('00000000-0000-4000-8000-0000000000d5', 're@example.test', '{"full_name":"UE"}'),
  ('00000000-0000-4000-8000-0000000000d6', 'rf@example.test', '{"full_name":"UF"}'),
  ('00000000-0000-4000-8000-0000000000d7', 'rg@example.test', '{"full_name":"UG"}'),
  ('00000000-0000-4000-8000-0000000000d8', 'rh@example.test', '{"full_name":"UH"}'),
  ('00000000-0000-4000-8000-0000000000d9', 'rm@example.test', '{"full_name":"UM"}');
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000d9', 'admin');
update identity.profiles set contact_whatsapp = '+525512345678' where user_id = '00000000-0000-4000-8000-0000000000d3';
create temp table kv (k text primary key, v text);
grant all on kv to public;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'ta', (select identity.become_coach())::text;
insert into tap (line) select throws_ok($q$select roster.create_invite_code()$q$, 'P0002', null, 'sin perfil todavía: aviso claro');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'tb', (select identity.become_coach())::text;

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
update roster.entitlements set plan_code = 'starter', max_athletes = 3;
update training.entitlements set plan_code = 'starter', max_workouts = 10;

-- códigos y límite

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select plan_code || max_athletes from roster.entitlements), 'starter3', 'coach ve su plan y su límite');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c1', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c2', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c3', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c4', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'cb', (select code from roster.create_invite_code('x'))::text;
insert into tap (line) select matches((select v from kv where k = 'c1'), '^[0-9A-HJKMNP-TV-Z]{8}$', 'formato del código');
insert into tap (line) select is((select count(*)::int from roster.invite_codes), 1, 'coach B solo ve su código');
insert into tap (line) select is((select count(*)::int from roster.entitlements), 1, 'coach B solo ve su límite');
insert into tap (line) select is((select count(*)::int from roster.coaches), 1, 'coach B solo ve su fila');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from roster.invite_codes), 0, 'atleta no ve códigos');
insert into tap (line) select throws_ok($q$select roster.create_invite_code()$q$, '42501', 'No autorizado', 'atleta no crea códigos');
insert into tap (line) select is((select roster.join_with_invite_code('ZZZZZZZZ')), 'invalid_code', 'código inventado');
insert into tap (line) select is((select roster.join_with_invite_code(null)), 'invalid_code', 'código vacío');
insert into tap (line) select is((select roster.join_with_invite_code(lower(left((select v from kv where k = 'c1'), 4)) || '-' || right((select v from kv where k = 'c1'), 4))), 'joined', 'acepta minúsculas y guion');
insert into tap (line) select is((select roster.join_with_invite_code((select v from kv where k = 'c2'))), 'already_joined', 'ya era atleta: no gasta el código');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select roster.join_with_invite_code((select v from kv where k = 'c1'))), 'invalid_code', 'código de un solo uso');
insert into tap (line) select is((select roster.join_with_invite_code((select v from kv where k = 'c2'))), 'joined', 'segundo atleta entra');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select roster.join_with_invite_code((select v from kv where k = 'c3'))), 'joined', 'el coach puede ser su propio atleta');

select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select is((select roster.join_with_invite_code((select v from kv where k = 'c4'))), 'coach_full', 'respeta el límite del plan');

select tests.act_as_postgres();
insert into tap (line) select is((select used_at is null from roster.invite_codes where code = (select v from kv where k = 'c4')), true, 'coach lleno no gasta el código');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

-- quién ve a quién

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select string_agg(full_name, ',' order by full_name) from identity.list_my_athletes()), 'UA,UC,UD', 'coach ve los nombres de sus atletas');
insert into tap (line) select is((select contact_whatsapp from identity.list_my_athletes() where full_name = 'UC'), '+525512345678', 'coach ve el WhatsApp de su atleta');
insert into tap (line) select is((select count(*)::int from identity.profiles), 1, 'coach no lee perfiles directo');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid), 0, 'coach B no ve relaciones de A');
insert into tap (line) select is((select count(*)::int from identity.list_my_athletes()), 0, 'coach B no ve atletas de A');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select string_agg(full_name, ',') from identity.list_my_coaches()), 'UA', 'atleta ve a su coach');
insert into tap (line) select is((select count(*)::int from roster.coaching_relationships), 1, 'atleta solo ve su relación');
insert into tap (line) select is((select count(*)::int from coaching.coach_profiles), 1, 'atleta ve el perfil de su coach');
insert into tap (line) select throws_ok($q$select * from identity.list_my_athletes()$q$, '42501', 'No autorizado', 'atleta no lista atletas');
insert into tap (line) select throws_ok($q$select * from identity.list_my_requesters()$q$, '42501', 'No autorizado', 'atleta no lista solicitantes');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select is((select (select count(*) from roster.coaching_relationships) + (select count(*) from identity.list_my_coaches())), 0::bigint, 'desconocido no ve nada');

-- escritura directa y funciones internas

select tests.act_as_postgres();
insert into kv select 'rc', (select (select id from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid and athlete_user_id = '00000000-0000-4000-8000-0000000000d3'))::text;
insert into kv select 'rd', (select (select id from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid and athlete_user_id = '00000000-0000-4000-8000-0000000000d4'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$update roster.entitlements set max_athletes = 999$q$, '42501', null, 'no se sube el límite');
insert into tap (line) select throws_ok($q$insert into roster.coaching_relationships (tenant_id, coach_user_id, athlete_user_id, status) values (gen_random_uuid(), auth.uid(), gen_random_uuid(), 'active')$q$, '42501', null, 'no agrega atletas a mano');
insert into tap (line) select throws_ok($q$update roster.coaching_relationships set status = 'active'$q$, '42501', null, 'no cambia relaciones a mano');
insert into tap (line) select throws_ok($q$delete from roster.coaching_relationships$q$, '42501', null, 'no borra relaciones');
insert into tap (line) select throws_ok($q$update roster.invite_codes set used_at = null$q$, '42501', null, 'no revive códigos');
insert into tap (line) select throws_ok($q$update roster.coaching_requests set status = 'accepted'$q$, '42501', null, 'no decide a mano');
insert into tap (line) select throws_ok($q$select 1 from roster.outbox$q$, '42501', null, 'outbox cerrada');
insert into tap (line) select throws_ok($q$select 1 from roster.inbox$q$, '42501', null, 'inbox cerrada');
insert into tap (line) select throws_ok($q$select 1 from identity.athlete_access$q$, '42501', null, 'copia de relación cerrada');
insert into tap (line) select throws_ok($q$select 1 from identity.request_access$q$, '42501', null, 'copia de solicitudes cerrada');
insert into tap (line) select throws_ok($q$select 1 from identity.inbox$q$, '42501', null, 'inbox de identity cerrada');
insert into tap (line) select throws_ok($q$select roster.activate_relationship(gen_random_uuid(), auth.uid())$q$, '42501', null, 'activate_relationship cerrada');
insert into tap (line) select throws_ok($q$select roster.finish_relationship(gen_random_uuid(), 'coach')$q$, '42501', null, 'finish_relationship cerrada');
insert into tap (line) select throws_ok($q$select roster.decide_request(gen_random_uuid(), 'accepted')$q$, '42501', null, 'decide_request cerrada');
insert into tap (line) select throws_ok($q$select roster.on_user_deactivated(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'handler de roster cerrado');
insert into tap (line) select throws_ok($q$select identity.on_relationship_changed(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'handler de identity cerrado');

-- terminar y regresar

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.end_relationship((select v from kv where k = 'rc')::uuid)$q$, '42501', 'No autorizado', 'coach B no termina relaciones de A');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.end_relationship((select v from kv where k = 'rc')::uuid)$q$, '42501', 'No autorizado', 'atleta no termina la de otro');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select roster.end_relationship((select v from kv where k = 'rc')::uuid)$q$, 'coach da de baja');
insert into tap (line) select throws_ok($q$select roster.end_relationship((select v from kv where k = 'rc')::uuid)$q$, '22023', null, 'no termina dos veces');
insert into tap (line) select is((select count(*)::int from roster.coaching_relationships where id = (select v from kv where k = 'rc')::uuid), 0, 'coach deja de ver a quien dio de baja');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select status || ended_by from roster.coaching_relationships), 'endedcoach', 'ex atleta conserva su registro');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from identity.list_my_athletes() where full_name = 'UC'), 0, 'coach ya no ve nombre ni WhatsApp');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from coaching.coach_profiles), 0, 'ex atleta ya no ve el perfil sin listar');
insert into tap (line) select is((select count(*)::int from identity.list_my_coaches()), 0, 'ex atleta sin coaches');

select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select is((select roster.join_with_invite_code((select v from kv where k = 'c4'))), 'joined', 'el lugar libre se puede usar');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select roster.end_relationship((select v from kv where k = 'rd')::uuid)$q$, 'atleta termina la suya');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select status || ended_by from roster.coaching_relationships where id = (select v from kv where k = 'rd')::uuid), 'endedathlete', 'coach ve que el atleta se fue');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c5', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select roster.join_with_invite_code((select v from kv where k = 'c5'))), 'joined', 'ex atleta regresa');
insert into tap (line) select is((select id::text || version from roster.coaching_relationships), (select v from kv where k = 'rc') || '3', 'reactiva la misma relación');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
update roster.outbox set status = 'pending', attempts = 0 where event_type = 'CoachingRelationshipEnded';
delete from identity.inbox;
delete from coaching.inbox;

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
insert into tap (line) select is((select i.status || c.status from identity.athlete_access i join coaching.athlete_access c using (tenant_id, athlete_user_id) where i.athlete_user_id = '00000000-0000-4000-8000-0000000000d3'), 'activeactive', 'un evento viejo no pisa al nuevo');

-- solicitudes

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.send_coaching_request((select v from kv where k = 'tb')::uuid, 'Hola')$q$, '22023', null, 'no se pide a un coach fuera del directorio');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
select coaching.update_my_coach_profile(p_slug => 'prueba-roster-b', p_brand_name => 'B');
select tests.act_as_postgres();
update coaching.coach_profiles set has_plan = true;

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select coaching.list_coach((select v from kv where k = 'tb')::uuid);

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into kv select 'q1', (select roster.send_coaching_request((select v from kv where k = 'tb')::uuid, 'Hola'))::text;
insert into tap (line) select throws_ok($q$select roster.send_coaching_request((select v from kv where k = 'tb')::uuid, 'Hola')$q$, '23505', null, 'una sola solicitud abierta');

select tests.act_as('00000000-0000-4000-8000-0000000000d7', '{"aal":"aal1"}');
insert into kv select 'q2', (select roster.send_coaching_request((select v from kv where k = 'tb')::uuid, 'Hola'))::text;
insert into tap (line) select is((select count(*)::int from roster.coaching_requests), 1, 'cada quien ve solo su solicitud');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select string_agg(full_name, ',' order by full_name) from identity.list_my_requesters()), 'UF,UG', 'coach ve nombre de quien pide');
insert into tap (line) select is((select count(*)::int from roster.coaching_requests where message = 'Hola'), 2, 'coach lee sus solicitudes');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from roster.coaching_requests), 0, 'coach A no ve solicitudes de B');
insert into tap (line) select throws_ok($q$select roster.accept_coaching_request((select v from kv where k = 'q1')::uuid)$q$, 'P0002', null, 'coach A no decide solicitudes de B: accept');
insert into tap (line) select throws_ok($q$select roster.decline_coaching_request((select v from kv where k = 'q1')::uuid)$q$, 'P0002', null, 'coach A no decide solicitudes de B: decline');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.accept_coaching_request((select v from kv where k = 'q1')::uuid)$q$, '42501', 'No autorizado', 'atleta no decide: accept');
insert into tap (line) select throws_ok($q$select roster.decline_coaching_request((select v from kv where k = 'q1')::uuid)$q$, '42501', 'No autorizado', 'atleta no decide: decline');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select roster.accept_coaching_request((select v from kv where k = 'q1')::uuid)$q$, 'coach acepta');
insert into tap (line) select throws_ok($q$select roster.decline_coaching_request((select v from kv where k = 'q1')::uuid)$q$, '22023', null, 'no se decide dos veces');
insert into tap (line) select lives_ok($q$select roster.decline_coaching_request((select v from kv where k = 'q2')::uuid)$q$, 'coach rechaza');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from identity.list_my_requesters()), 0, 'solicitud cerrada: ya no ve nombres');
insert into tap (line) select is((select string_agg(full_name, ',') from identity.list_my_athletes()), 'UF', 'el aceptado es su atleta');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.send_coaching_request((select v from kv where k = 'tb')::uuid, 'Hola')$q$, '22023', null, 'su atleta no manda solicitud');

select tests.act_as('00000000-0000-4000-8000-0000000000d7', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select roster.send_coaching_request((select v from kv where k = 'tb')::uuid, 'Hola')$q$, 'el rechazado puede volver a pedir');
insert into tap (line) select is((select roster.join_with_invite_code((select v from kv where k = 'cb'))), 'joined', 'entra con código');
insert into tap (line) select is((select string_agg(status, ',' order by status) from roster.coaching_requests), 'accepted,declined', 'el código cierra la solicitud abierta');

select tests.act_as('00000000-0000-4000-8000-0000000000d8', '{"aal":"aal1"}');
insert into kv select 'q3', (select roster.send_coaching_request((select v from kv where k = 'tb')::uuid, 'Hola'))::text;

select tests.act_as_postgres();
update roster.entitlements set max_athletes = 2 where tenant_id = (select v from kv where k = 'tb')::uuid;

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.accept_coaching_request((select v from kv where k = 'q3')::uuid)$q$, '22023', null, 'aceptar respeta el límite');

-- cancelar, vencer y adivinar códigos

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c6', (select code from roster.create_invite_code('x'))::text;
insert into kv select 'i6', (select id from roster.invite_codes where code = (select v from kv where k = 'c6'))::text;
insert into tap (line) select is((select expires_at - created_at from roster.invite_codes where id = (select v from kv where k = 'i6')::uuid), interval '7 days', 'vence a los 7 días');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.revoke_invite_code((select v from kv where k = 'i6')::uuid)$q$, 'P0002', null, 'coach B no cancela códigos de A');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select roster.revoke_invite_code((select v from kv where k = 'i6')::uuid)$q$, 'coach cancela su código');
insert into tap (line) select throws_ok($q$select roster.revoke_invite_code((select v from kv where k = 'i6')::uuid)$q$, '22023', null, 'no se cancela dos veces');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c7', (select code from roster.create_invite_code('x'))::text;

select tests.act_as_postgres();
update roster.entitlements set max_athletes = 50;
update roster.invite_codes set expires_at = now() - interval '1 second' where code = (select v from kv where k = 'c7');

select tests.act_as('00000000-0000-4000-8000-0000000000d8', '{"aal":"aal1"}');
insert into tap (line) select is((select roster.join_with_invite_code((select v from kv where k = 'c6'))), 'invalid_code', 'código cancelado');
insert into tap (line) select is((select roster.join_with_invite_code((select v from kv where k = 'c7'))), 'invalid_code', 'código vencido');
select roster.join_with_invite_code('ZZZZZZZZ') from generate_series(1, 8);
insert into tap (line) select throws_ok($q$select roster.join_with_invite_code('ZZZZZZZZ')$q$, '54000', null, 'adivinar códigos se bloquea');

-- cuentas desactivadas

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'c8', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select identity.deactivate_user('00000000-0000-4000-8000-0000000000d1');
select identity.deactivate_user('00000000-0000-4000-8000-0000000000d6');

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select roster.join_with_invite_code((select v from kv where k = 'c8'))), 'invalid_code', 'código de coach desactivado no sirve');

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.join_with_invite_code((select v from kv where k = 'c8'))$q$, '42501', 'No autorizado', 'desactivado no usa códigos');
insert into tap (line) select throws_ok($q$select roster.send_coaching_request((select v from kv where k = 'tb')::uuid, 'Hola')$q$, '42501', 'No autorizado', 'desactivado no manda solicitudes');
insert into tap (line) select throws_ok($q$select roster.end_relationship((select id from roster.coaching_relationships where tenant_id = (select v from kv where k = 'tb')::uuid and athlete_user_id = '00000000-0000-4000-8000-0000000000d6'))$q$, '42501', 'No autorizado', 'desactivado no termina relaciones');
insert into tap (line) select throws_ok($q$select * from identity.list_my_coaches()$q$, '42501', 'No autorizado', 'desactivado no lista coaches');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.create_invite_code()$q$, '42501', 'No autorizado', 'coach desactivado no crea códigos');
insert into tap (line) select throws_ok($q$select * from identity.list_my_athletes()$q$, '42501', 'No autorizado', 'coach desactivado no lista atletas');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
insert into tap (line) select is((select count(*)::int from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid and status <> 'ended'), 0, 'terminan las relaciones del coach desactivado');
insert into tap (line) select is((select count(*)::int from roster.invite_codes where tenant_id = (select v from kv where k = 'ta')::uuid and used_at is null and revoked_at is null), 0, 'se cancelan sus códigos');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select string_agg(full_name, ',') from identity.list_my_athletes()), 'UG', 'el atleta desactivado libera su lugar');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from (select status, attempts from identity.outbox union all select status, attempts from coaching.outbox union all select status, attempts from roster.outbox) x where attempts > 0 and status <> 'done'), 0, 'ningún evento falló');
insert into tap (line) select is((select count(*)::int from audit.log where schema_name = 'roster' and (after ? 'code' or after ? 'message' or after ? 'label')), 0, 'la bitácora no guarda códigos ni mensajes');

-- anon
select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select 1 from roster.coaching_relationships$q$, '42501', null, 'anon: 1 from roster.coaching_relationships');
insert into tap (line) select throws_ok($q$select 1 from roster.invite_codes$q$, '42501', null, 'anon: 1 from roster.invite_codes');
insert into tap (line) select throws_ok($q$select 1 from roster.coaching_requests$q$, '42501', null, 'anon: 1 from roster.coaching_requests');
insert into tap (line) select throws_ok($q$select 1 from roster.entitlements$q$, '42501', null, 'anon: 1 from roster.entitlements');
insert into tap (line) select throws_ok($q$select roster.join_with_invite_code('ZZZZZZZZ')$q$, '42501', null, 'anon: roster.join_with_invite_code(ZZZZZZZZ)');
insert into tap (line) select throws_ok($q$select roster.send_coaching_request(gen_random_uuid())$q$, '42501', null, 'anon: roster.send_coaching_request(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select * from identity.list_my_athletes()$q$, '42501', null, 'anon: * from identity.list_my_athletes()');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('roster', 'identity', 'coaching') and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no ejecuta nada');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('roster', 'identity') and c.relkind = 'r' and not c.relrowsecurity), 0, 'toda tabla tiene RLS');
insert into tap (line) select is((select count(*)::int from pg_policies where schemaname = 'roster' and (cmd <> 'SELECT' or qual = 'true')), 0, 'sin policies de escritura ni abiertas');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
