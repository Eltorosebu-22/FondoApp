-- Precios sin cuenta y aceptación de términos (docs/security/access-matrix.md, ADR-057).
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
insert into tap (line) select plan(37);

select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'ta@example.test', '{"full_name":"TA","role":"admin","roles":["admin"],"terms_version":"2026-12-borrador","terms_accepted_at":"2001-01-01","accepted_at":"2001-01-01"}'),
  ('00000000-0000-4000-8000-0000000000a2', 'tb@example.test', '{"full_name":"TB","terms_version":"2026-12-borrador"}'),
  ('00000000-0000-4000-8000-0000000000a3', 'tc@example.test', '{"full_name":"TC","terms_version":"<script> RARO"}'),
  ('00000000-0000-4000-8000-0000000000a4', 'td@example.test', '{"full_name":"TD"}');
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000a4', 'admin');

insert into tap (line) select is((select count(*)::int from identity.profiles where user_id in ('00000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-0000000000a2','00000000-0000-4000-8000-0000000000a3','00000000-0000-4000-8000-0000000000a4')), 4, 'todos los registros crean perfil, con o sin términos');
insert into tap (line) select is((select count(*)::int from identity.outbox where payload ->> 'user_id' in ('00000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-0000000000a2','00000000-0000-4000-8000-0000000000a3','00000000-0000-4000-8000-0000000000a4')), 4, 'y su evento');
insert into tap (line) select is((select string_agg(role, ',') from identity.user_roles where user_id = '00000000-0000-4000-8000-0000000000a1'), 'athlete', 'los metadatos no dan admin');
insert into tap (line) select is((select terms_version from identity.terms_acceptances where user_id = '00000000-0000-4000-8000-0000000000a1'), '2026-12-borrador', 'guarda la versión aceptada');
insert into tap (line) select is((select accepted_at from identity.terms_acceptances where user_id = '00000000-0000-4000-8000-0000000000a1'), now(), 'la hora es de la base, no del navegador');
insert into tap (line) select is((select count(*)::int from identity.terms_acceptances where user_id in ('00000000-0000-4000-8000-0000000000a3','00000000-0000-4000-8000-0000000000a4')), 0, 'versión rara o ausente no se guarda');
insert into tap (line) select throws_ok($q$update identity.terms_acceptances set terms_version = 'x' where user_id = '00000000-0000-4000-8000-0000000000a1'$q$, '42501', null, 'ni el dueño de la base edita');
insert into tap (line) select throws_ok($q$delete from identity.terms_acceptances where user_id = '00000000-0000-4000-8000-0000000000a1'$q$, '42501', null, 'ni borra');

-- anon: solo los precios
select tests.act_as_anon();
insert into tap (line) select is((select count(*)::int from public.get_public_prices()), 3, 'anon ve los tres planes activos');
insert into tap (line) select is((select string_agg(k, ',' order by k) from (select distinct jsonb_object_keys(to_jsonb(p)) k from public.get_public_prices() p) s), 'code,max_athletes,name,price_month_cents,price_year_cents', 'solo columnas públicas');
insert into tap (line) select is((select count(*)::int from public.get_public_prices() where code = 'none'), 0, 'no sale el plan interno');
insert into tap (line) select throws_ok($q$select 1 from billing.plans$q$, '42501', null, 'anon no lee la tabla de planes');
insert into tap (line) select throws_ok($q$select 1 from identity.terms_acceptances$q$, '42501', null, 'anon no lee aceptaciones');
insert into tap (line) select throws_ok($q$insert into identity.terms_acceptances values ('00000000-0000-4000-8000-0000000000a1', 'x')$q$, '42501', null, 'anon no escribe aceptaciones');

select tests.act_as_postgres();
update billing.plans set is_active = false where code = 'elite';
select tests.act_as_anon();
insert into tap (line) select is((select string_agg(code, ',') from public.get_public_prices()), 'starter,pro', 'un plan apagado deja de verse');

select tests.act_as('00000000-0000-4000-8000-0000000000a1', '{"roles":["athlete"]}');
insert into tap (line) select is((select string_agg(user_id::text, ',') from identity.terms_acceptances), '00000000-0000-4000-8000-0000000000a1', 'atleta ve solo la suya');
insert into tap (line) select is((select count(*)::int from public.get_public_prices()), 2, 'atleta ve los precios');
insert into tap (line) select throws_ok($q$insert into identity.terms_acceptances values ('00000000-0000-4000-8000-0000000000a1', 'x')$q$, '42501', null, 'atleta no inserta');
insert into tap (line) select throws_ok($q$update identity.terms_acceptances set terms_version = 'x'$q$, '42501', null, 'atleta no edita');
insert into tap (line) select throws_ok($q$delete from identity.terms_acceptances$q$, '42501', null, 'atleta no borra');

select tests.act_as('00000000-0000-4000-8000-0000000000a2', '{"roles":["athlete","coach","admin"],"aal":"aal2"}');
insert into tap (line) select is((select string_agg(user_id::text, ',') from identity.terms_acceptances), '00000000-0000-4000-8000-0000000000a2', 'otra persona con token que dice admin ve solo la suya');
insert into tap (line) select is((select count(*)::int from public.get_public_prices()), 2, 'otra persona con token que dice admin ve los precios');
insert into tap (line) select throws_ok($q$insert into identity.terms_acceptances values ('00000000-0000-4000-8000-0000000000a2', 'x')$q$, '42501', null, 'otra persona con token que dice admin no inserta');
insert into tap (line) select throws_ok($q$update identity.terms_acceptances set terms_version = 'x'$q$, '42501', null, 'otra persona con token que dice admin no edita');
insert into tap (line) select throws_ok($q$delete from identity.terms_acceptances$q$, '42501', null, 'otra persona con token que dice admin no borra');

select tests.act_as('00000000-0000-4000-8000-0000000000a4', '{"roles":["athlete","admin"],"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from identity.terms_acceptances), 0, 'admin sin dos pasos no ve las ajenas');
insert into tap (line) select is((select count(*)::int from public.get_public_prices()), 2, 'admin sin dos pasos ve los precios');
insert into tap (line) select throws_ok($q$insert into identity.terms_acceptances values ('00000000-0000-4000-8000-0000000000a4', 'x')$q$, '42501', null, 'admin sin dos pasos no inserta');
insert into tap (line) select throws_ok($q$update identity.terms_acceptances set terms_version = 'x'$q$, '42501', null, 'admin sin dos pasos no edita');
insert into tap (line) select throws_ok($q$delete from identity.terms_acceptances$q$, '42501', null, 'admin sin dos pasos no borra');

select tests.act_as('00000000-0000-4000-8000-0000000000a4', '{"roles":["athlete","admin"],"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from identity.terms_acceptances where user_id in ('00000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-0000000000a2','00000000-0000-4000-8000-0000000000a3','00000000-0000-4000-8000-0000000000a4')), 2, 'admin ve todas');
insert into tap (line) select is((select count(*)::int from public.get_public_prices()), 2, 'admin ve los precios');
insert into tap (line) select throws_ok($q$insert into identity.terms_acceptances values ('00000000-0000-4000-8000-0000000000a4', 'x')$q$, '42501', null, 'admin no inserta');
insert into tap (line) select throws_ok($q$update identity.terms_acceptances set terms_version = 'x'$q$, '42501', null, 'admin no edita');
insert into tap (line) select throws_ok($q$delete from identity.terms_acceptances$q$, '42501', null, 'admin no borra');

select tests.act_as_postgres();
insert into tap (line) select is((select string_agg(p.oid::regprocedure::text, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','identity','ops','audit','coaching','roster','training','delivery','billing','scheduling','notifications') and has_function_privilege('anon', p.oid, 'execute')), 'get_public_prices()', 'es la única función de Afondo que anon ejecuta');
insert into tap (line) select ok(not has_function_privilege('authenticated', 'identity.handle_new_user()', 'execute') and not has_function_privilege('authenticated', 'identity.block_change()', 'execute'), 'los triggers no se llaman a mano');

insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
