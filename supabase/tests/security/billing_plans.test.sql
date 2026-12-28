-- Matriz de acceso de la migración 9 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(118);

select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'za@example.test', '{"full_name":"UA"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'zb@example.test', '{"full_name":"UB"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'zc@example.test', '{"full_name":"UC"}'),
  ('00000000-0000-4000-8000-0000000000d4', 'zd@example.test', '{"full_name":"UD"}'),
  ('00000000-0000-4000-8000-0000000000d5', 'ze@example.test', '{"full_name":"UE"}'),
  ('00000000-0000-4000-8000-0000000000d6', 'zf@example.test', '{"full_name":"UF"}'),
  ('00000000-0000-4000-8000-0000000000d7', 'zg@example.test', '{"full_name":"UG"}'),
  ('00000000-0000-4000-8000-0000000000d8', 'zh@example.test', '{"full_name":"UH"}'),
  ('00000000-0000-4000-8000-0000000000d9', 'zm@example.test', '{"full_name":"UM"}');
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000d9', 'admin');
create temp table kv (k text primary key, v text);
grant all on kv to public;
insert into billing.plans (code, name, position, max_athletes, max_workouts, price_month_cents, price_year_cents) values ('dos', 'Dos', 90, 2, 1, 1, 1);

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'ta', (select identity.become_coach())::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into kv select 'tb', (select identity.become_coach())::text;

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

-- sin plan

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select plan_code || max_athletes || source from billing.entitlements), 'none0none', 'coach nuevo empieza sin plan');
insert into tap (line) select throws_ok($q$select roster.create_invite_code('x')$q$, 'PT402', 'Tu cuenta no tiene un plan activo', 'sin plan no puede invitar');
insert into tap (line) select throws_ok($q$select training.create_workout('10000000-0000-4000-8000-000000000001')$q$, 'PT402', 'Tu cuenta no tiene un plan activo', 'sin plan no puede crear rutina');
insert into tap (line) select throws_ok($q$select training.create_exercise('Curl', 'arms')$q$, 'PT402', 'Tu cuenta no tiene un plan activo', 'sin plan no puede crear ejercicio');
insert into tap (line) select throws_ok($q$select training.create_format('x', 'hybrid', 'free')$q$, 'PT402', 'Tu cuenta no tiene un plan activo', 'sin plan no puede crear formato');
insert into tap (line) select throws_ok($q$select training.set_use_afondo_library(false)$q$, 'PT402', 'Tu cuenta no tiene un plan activo', 'sin plan no puede cambiar biblioteca');
insert into tap (line) select is((select count(*)::int from billing.plans where code in ('starter', 'pro', 'elite')), 3, 've los planes');
insert into tap (line) select is((select count(*)::int from billing.plans where code = 'none'), 0, 'sin plan no se ofrece');

-- quién regala planes

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'pro', now() + interval '9 days', null)$q$, '42501', 'No autorizado', 'coach no regala plan');
insert into tap (line) select throws_ok($q$select billing.end_courtesy((select v from kv where k = 'ta')::uuid)$q$, '42501', 'No autorizado', 'coach no quita plan');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'pro', now() + interval '9 days', null)$q$, '42501', 'No autorizado', 'otro coach no regala plan');
insert into tap (line) select throws_ok($q$select billing.end_courtesy((select v from kv where k = 'ta')::uuid)$q$, '42501', 'No autorizado', 'otro coach no quita plan');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'pro', now() + interval '9 days', null)$q$, '42501', 'No autorizado', 'atleta no regala plan');
insert into tap (line) select throws_ok($q$select billing.end_courtesy((select v from kv where k = 'ta')::uuid)$q$, '42501', 'No autorizado', 'atleta no quita plan');

select tests.act_as('00000000-0000-4000-8000-0000000000d8', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'pro', now() + interval '9 days', null)$q$, '42501', 'No autorizado', 'sin rol no regala plan');
insert into tap (line) select throws_ok($q$select billing.end_courtesy((select v from kv where k = 'ta')::uuid)$q$, '42501', 'No autorizado', 'sin rol no quita plan');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'pro', now() + interval '9 days', null)$q$, '42501', 'No autorizado', 'admin sin 2FA no regala plan');
insert into tap (line) select throws_ok($q$select billing.end_courtesy((select v from kv where k = 'ta')::uuid)$q$, '42501', 'No autorizado', 'admin sin 2FA no quita plan');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'nada', now() + interval '9 days', null)$q$, '22023', null, 'plan inventado');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'none', now() + interval '9 days', null)$q$, '22023', null, 'sin plan no se regala');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'pro', now() + interval '-1 day', null)$q$, '22023', null, 'fecha pasada');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'pro', now() + interval '0 days', null)$q$, '22023', null, 'fecha de ahora mismo');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'pro', now() + interval '733 days', null)$q$, '22023', null, 'más de 2 años');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'pro', null)$q$, '22023', null, 'sin fecha');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy(gen_random_uuid(), 'pro', now() + interval '9 days')$q$, 'P0002', null, 'coach inexistente');
insert into tap (line) select throws_ok($q$select billing.end_courtesy(gen_random_uuid())$q$, 'P0002', null, 'quitar a inexistente');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'pro', now() + interval '9 days', repeat('x', 201))$q$, '22023', null, 'nota larga');
insert into tap (line) select lives_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'starter', now() + interval '30 days', 'piloto')$q$, 'admin regala Starter');
insert into tap (line) select lives_ok($q$select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'starter', now() + interval '30 days', null)$q$, 'reintento igual');
insert into tap (line) select is((select count(*)::int from billing.courtesies), 1, 'reintento no duplica');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
insert into tap (line) select is((select r.plan_code || r.max_athletes || coalesce(t.max_workouts::text, '-') from roster.entitlements r join training.entitlements t using (tenant_id) where tenant_id = (select v from kv where k = 'ta')::uuid), 'starter15-', 'el límite llega a roster y training');
insert into tap (line) select is((select plan_code from billing.entitlements where tenant_id = (select v from kv where k = 'tb')::uuid), 'none', 'el otro coach no cambia');

-- quién ve planes

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from billing.entitlements where plan_code = 'starter' and ends_at > now()), 1, 'coach ve su plan y su fecha');
insert into tap (line) select is((select count(*)::int from billing.courtesies), 0, 'coach no ve la nota');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from billing.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid), 0, 'B no ve el plan de A');
insert into tap (line) select is((select count(*)::int from billing.coaches where tenant_id = (select v from kv where k = 'ta')::uuid), 0, 'B no ve a A');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from billing.entitlements), 0, 'atleta no ve planes de coaches');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from billing.courtesies), 0, 'admin sin 2FA no ve notas');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from billing.entitlements e join billing.coaches c using (tenant_id) where c.coach_user_id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2')), 2, 'admin ve todos');

-- congelar al bajar

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'cC', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'cC'));

select tests.act_as_postgres();
update roster.coaching_relationships set started_at = now() - interval '9 days' where athlete_user_id = '00000000-0000-4000-8000-0000000000d3';

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'cD', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'cD'));

select tests.act_as_postgres();
update roster.coaching_relationships set started_at = now() - interval '8 days' where athlete_user_id = '00000000-0000-4000-8000-0000000000d4';

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'cE', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'cE'));

select tests.act_as_postgres();
update roster.coaching_relationships set started_at = now() - interval '7 days' where athlete_user_id = '00000000-0000-4000-8000-0000000000d5';

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'cF', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d6', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'cF'));

select tests.act_as_postgres();
update roster.coaching_relationships set started_at = now() - interval '6 days' where athlete_user_id = '00000000-0000-4000-8000-0000000000d6';

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'cG', (select code from roster.create_invite_code('x'))::text;

select tests.act_as('00000000-0000-4000-8000-0000000000d7', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'cG'));

select tests.act_as_postgres();
update roster.coaching_relationships set started_at = now() - interval '5 days' where athlete_user_id = '00000000-0000-4000-8000-0000000000d7';

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select training.create_workout('10000000-0000-4000-8000-000000000001');
select training.create_workout('10000000-0000-4000-8000-000000000002');
insert into kv select 'e', (select training.create_exercise('Curl', 'arms'))::text;
insert into kv select 'f', (select training.create_format('x', 'hybrid', 'free'))::text;
insert into tap (line) select throws_ok($q$select roster.choose_active_athletes(array['00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d8']::uuid[])$q$, '22023', null, 'no elige a quien no es su atleta');
insert into tap (line) select throws_ok($q$select roster.choose_active_athletes(null)$q$, '22023', null, 'elección nula');
insert into tap (line) select lives_ok($q$select roster.choose_active_athletes(array['00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d4']::uuid[])$q$, 'elige antes de bajar');

select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.choose_active_athletes(array['00000000-0000-4000-8000-0000000000d3']::uuid[])$q$, '22023', null, 'B no elige atletas de A');
insert into tap (line) select throws_ok($q$select roster.unfreeze_athlete('00000000-0000-4000-8000-0000000000d3')$q$, '42501', 'No autorizado', 'B no activa atletas de A');

select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.choose_active_athletes(array['00000000-0000-4000-8000-0000000000d3']::uuid[])$q$, '42501', 'No autorizado', 'atleta no elige');
insert into tap (line) select throws_ok($q$select roster.unfreeze_athlete('00000000-0000-4000-8000-0000000000d3')$q$, '42501', 'No autorizado', 'atleta no se activa');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'dos', now() + interval '20 days', null);

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as_postgres();
insert into tap (line) select is((select coalesce(string_agg(case athlete_user_id when '00000000-0000-4000-8000-0000000000d3' then 'C' when '00000000-0000-4000-8000-0000000000d4' then 'D' when '00000000-0000-4000-8000-0000000000d5' then 'E' when '00000000-0000-4000-8000-0000000000d6' then 'F' when '00000000-0000-4000-8000-0000000000d7' then 'G' end, '' order by athlete_user_id), '') from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'active'), 'CD', 'siguen los elegidos');

select tests.act_as_postgres();
insert into tap (line) select is((select coalesce(string_agg(case athlete_user_id when '00000000-0000-4000-8000-0000000000d3' then 'C' when '00000000-0000-4000-8000-0000000000d4' then 'D' when '00000000-0000-4000-8000-0000000000d5' then 'E' when '00000000-0000-4000-8000-0000000000d6' then 'F' when '00000000-0000-4000-8000-0000000000d7' then 'G' end, '' order by athlete_user_id), '') from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'frozen'), 'EFG', 'el resto se congela');
insert into tap (line) select is((select count(*)::int from coaching.athlete_access where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'frozen'), 3, 'congelados en coaching');
insert into tap (line) select is((select count(*)::int from identity.athlete_access where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'frozen'), 3, 'congelados en identity');
insert into tap (line) select is((select count(*)::int from training.athlete_access where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'frozen'), 3, 'congelados en training');
insert into tap (line) select is((select count(*)::int from delivery.athlete_access where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'frozen'), 3, 'congelados en delivery');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.choose_active_athletes(array['00000000-0000-4000-8000-0000000000d5', '00000000-0000-4000-8000-0000000000d6']::uuid[])$q$, '22023', null, 'no rota atletas');
insert into tap (line) select throws_ok($q$select roster.unfreeze_athlete('00000000-0000-4000-8000-0000000000d5')$q$, '54000', null, 'no activa sin lugar');
insert into tap (line) select throws_ok($q$select training.create_workout('10000000-0000-4000-8000-000000000003')$q$, '54000', null, 'no crea rutinas de más');
insert into tap (line) select is((select count(*)::int from training.workouts), 2, 'conserva las rutinas de más');
select roster.end_relationship((select id from roster.coaching_relationships where athlete_user_id = '00000000-0000-4000-8000-0000000000d3'));
insert into tap (line) select lives_ok($q$select roster.unfreeze_athlete('00000000-0000-4000-8000-0000000000d5')$q$, 'uno termina y entra otro');
insert into tap (line) select lives_ok($q$select roster.unfreeze_athlete('00000000-0000-4000-8000-0000000000d5')$q$, 'reintento no falla');
insert into tap (line) select throws_ok($q$select roster.unfreeze_athlete('00000000-0000-4000-8000-0000000000d6')$q$, '54000', null, 'solo entra uno');

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as_postgres();
insert into tap (line) select is((select coalesce(string_agg(case athlete_user_id when '00000000-0000-4000-8000-0000000000d3' then 'C' when '00000000-0000-4000-8000-0000000000d4' then 'D' when '00000000-0000-4000-8000-0000000000d5' then 'E' when '00000000-0000-4000-8000-0000000000d6' then 'F' when '00000000-0000-4000-8000-0000000000d7' then 'G' end, '' order by athlete_user_id), '') from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'active'), 'DE', 'quedan 2');

-- vence: sin plan

select tests.act_as_postgres();
update billing.courtesies set ends_at = now() - interval '1 minute' where tenant_id = (select v from kv where k = 'ta')::uuid and closed_at is null;
select billing.expire_courtesies();
select billing.expire_courtesies();

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
insert into tap (line) select is((select plan_code || source from billing.entitlements where tenant_id = (select v from kv where k = 'ta')::uuid), 'nonenone', 'al vencer queda sin plan');

select tests.act_as_postgres();
insert into tap (line) select is((select coalesce(string_agg(case athlete_user_id when '00000000-0000-4000-8000-0000000000d3' then 'C' when '00000000-0000-4000-8000-0000000000d4' then 'D' when '00000000-0000-4000-8000-0000000000d5' then 'E' when '00000000-0000-4000-8000-0000000000d6' then 'F' when '00000000-0000-4000-8000-0000000000d7' then 'G' end, '' order by athlete_user_id), '') from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'active'), '', 'sin plan nadie queda activo');

select tests.act_as_postgres();
insert into tap (line) select is((select coalesce(string_agg(case athlete_user_id when '00000000-0000-4000-8000-0000000000d3' then 'C' when '00000000-0000-4000-8000-0000000000d4' then 'D' when '00000000-0000-4000-8000-0000000000d5' then 'E' when '00000000-0000-4000-8000-0000000000d6' then 'F' when '00000000-0000-4000-8000-0000000000d7' then 'G' end, '' order by athlete_user_id), '') from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'frozen'), 'DEFG', 'todos congelados, nada borrado');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from training.workouts), 2, 'sigue viendo sus rutinas');
insert into tap (line) select is((select count(*)::int from roster.coaching_relationships where status = 'frozen'), 4, 'sigue viendo a sus atletas');
insert into tap (line) select throws_ok($q$select training.save_workout('10000000-0000-4000-8000-000000000001', 1, 'z')$q$, 'PT402', 'Tu cuenta no tiene un plan activo', 'sin plan no puede editar rutina');
insert into tap (line) select throws_ok($q$select training.set_workout_deleted('10000000-0000-4000-8000-000000000001', true)$q$, 'PT402', 'Tu cuenta no tiene un plan activo', 'sin plan no puede borrar rutina');
insert into tap (line) select throws_ok($q$select training.set_workout_visibility('10000000-0000-4000-8000-000000000001', 'athletes')$q$, 'PT402', 'Tu cuenta no tiene un plan activo', 'sin plan no puede cambiar audiencia');
insert into tap (line) select throws_ok($q$select training.copy_workout('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000009')$q$, 'PT402', 'Tu cuenta no tiene un plan activo', 'sin plan no puede copiar rutina');
insert into tap (line) select throws_ok($q$select training.update_exercise((select v from kv where k = 'e')::uuid, p_name => 'z')$q$, 'PT402', 'Tu cuenta no tiene un plan activo', 'sin plan no puede editar ejercicio');
insert into tap (line) select throws_ok($q$select training.update_format((select v from kv where k = 'f')::uuid, p_name => 'z')$q$, 'PT402', 'Tu cuenta no tiene un plan activo', 'sin plan no puede editar formato');
insert into tap (line) select throws_ok($q$select roster.create_invite_code('x')$q$, 'PT402', 'Tu cuenta no tiene un plan activo', 'sin plan no puede invitar');
insert into tap (line) select throws_ok($q$select roster.unfreeze_athlete('00000000-0000-4000-8000-0000000000d4')$q$, '54000', null, 'sin plan no activa');
insert into tap (line) select throws_ok($q$select roster.choose_active_athletes(array['00000000-0000-4000-8000-0000000000d4']::uuid[])$q$, '22023', null, 'sin plan no elige');
insert into tap (line) select throws_ok($q$select delivery.apply_calendar_changes(jsonb_build_array(jsonb_build_object('op', 'add', 'id', '10000000-0000-4000-8000-000000000008', 'athlete_user_id', '00000000-0000-4000-8000-0000000000d4', 'workout_id', '10000000-0000-4000-8000-000000000001', 'date', now()::date)))$q$, null, 'No es tu atleta activo', 'sin plan no asigna');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'dos', now() + interval '40 days', null);

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as_postgres();
insert into tap (line) select is((select coalesce(string_agg(case athlete_user_id when '00000000-0000-4000-8000-0000000000d3' then 'C' when '00000000-0000-4000-8000-0000000000d4' then 'D' when '00000000-0000-4000-8000-0000000000d5' then 'E' when '00000000-0000-4000-8000-0000000000d6' then 'F' when '00000000-0000-4000-8000-0000000000d7' then 'G' end, '' order by athlete_user_id), '') from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'active'), 'DE', 'vuelve a pagar: los mismos atletas');

-- elegir en los 7 días

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'pro', now() + interval '41 days', null);

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as_postgres();
insert into tap (line) select is((select coalesce(string_agg(case athlete_user_id when '00000000-0000-4000-8000-0000000000d3' then 'C' when '00000000-0000-4000-8000-0000000000d4' then 'D' when '00000000-0000-4000-8000-0000000000d5' then 'E' when '00000000-0000-4000-8000-0000000000d6' then 'F' when '00000000-0000-4000-8000-0000000000d7' then 'G' end, '' order by athlete_user_id), '') from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'active'), 'DEFG', 'al subir entran todos');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'dos', now() + interval '42 days', null);

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as_postgres();
insert into tap (line) select is((select coalesce(string_agg(case athlete_user_id when '00000000-0000-4000-8000-0000000000d3' then 'C' when '00000000-0000-4000-8000-0000000000d4' then 'D' when '00000000-0000-4000-8000-0000000000d5' then 'E' when '00000000-0000-4000-8000-0000000000d6' then 'F' when '00000000-0000-4000-8000-0000000000d7' then 'G' end, '' order by athlete_user_id), '') from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'active'), 'FG', 'sin elegir: los más recientes');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.choose_active_athletes(array['00000000-0000-4000-8000-0000000000d4', '00000000-0000-4000-8000-0000000000d5', '00000000-0000-4000-8000-0000000000d6']::uuid[])$q$, '22023', null, 'no elige más de su límite');
insert into tap (line) select throws_ok($q$select roster.choose_active_athletes('{}')$q$, '22023', null, 'no elige a nadie');
insert into tap (line) select lives_ok($q$select roster.choose_active_athletes(array['00000000-0000-4000-8000-0000000000d4', '00000000-0000-4000-8000-0000000000d6']::uuid[])$q$, 'elige una vez');

select tests.act_as_postgres();
insert into tap (line) select is((select coalesce(string_agg(case athlete_user_id when '00000000-0000-4000-8000-0000000000d3' then 'C' when '00000000-0000-4000-8000-0000000000d4' then 'D' when '00000000-0000-4000-8000-0000000000d5' then 'E' when '00000000-0000-4000-8000-0000000000d6' then 'F' when '00000000-0000-4000-8000-0000000000d7' then 'G' end, '' order by athlete_user_id), '') from roster.coaching_relationships where tenant_id = (select v from kv where k = 'ta')::uuid and status = 'active'), 'DF', 'aplica al momento');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.choose_active_athletes(array['00000000-0000-4000-8000-0000000000d5']::uuid[])$q$, '22023', null, 'ya no elige otra vez');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'pro', now() + interval '43 days', null);

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'dos', now() + interval '44 days', null);

select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

select tests.act_as_postgres();
update roster.entitlements set choice_until = now() where tenant_id = (select v from kv where k = 'ta')::uuid;

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.choose_active_athletes(array['00000000-0000-4000-8000-0000000000d4']::uuid[])$q$, '22023', null, 'pasados los 7 días no elige');

-- eventos viejos

select tests.act_as_postgres();
select roster.on_entitlements_changed(gen_random_uuid(), 'x', (select v from kv where k = 'ta')::uuid, '{"plan_code":"elite","max_athletes":100,"version":1}');
select training.on_entitlements_changed(gen_random_uuid(), 'x', (select v from kv where k = 'ta')::uuid, '{"plan_code":"elite","max_workouts":null,"version":1}');
insert into tap (line) select is((select r.plan_code || t.plan_code from roster.entitlements r join training.entitlements t using (tenant_id) where tenant_id = (select v from kv where k = 'ta')::uuid), 'dosdos', 'evento viejo no pisa');
insert into tap (line) select is((select count(*)::int from audit.log where table_name = 'courtesies' and after ? 'note'), 0, 'la nota no va a la bitácora');
insert into tap (line) select is((select (count(*) > 3)::int from audit.log where table_name = 'courtesies'), 1, 'cortesías auditadas');
insert into tap (line) select is((select count(*)::int from cron.job where jobname = 'expire-courtesies' and active), 1, 'vencimiento programado');

-- escritura directa

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$update billing.entitlements set plan_code = 'elite'$q$, '42501', null, 'cerrado: update billing.entitlements set plan_code = elite');
insert into tap (line) select throws_ok($q$update billing.plans set price_month_cents = 1$q$, '42501', null, 'cerrado: update billing.plans set price_month_cents = 1');
insert into tap (line) select throws_ok($q$delete from billing.plans$q$, '42501', null, 'cerrado: delete from billing.plans');
insert into tap (line) select throws_ok($q$insert into billing.courtesies (tenant_id) values (gen_random_uuid())$q$, '42501', null, 'cerrado: insert into billing.courtesies (tenant_id) values (gen_');
insert into tap (line) select throws_ok($q$insert into billing.coaches values (gen_random_uuid(), gen_random_uuid())$q$, '42501', null, 'cerrado: insert into billing.coaches values (gen_random_uuid(), ');
insert into tap (line) select throws_ok($q$select 1 from billing.outbox$q$, '42501', null, 'cerrado: select 1 from billing.outbox');
insert into tap (line) select throws_ok($q$select 1 from billing.inbox$q$, '42501', null, 'cerrado: select 1 from billing.inbox');
insert into tap (line) select throws_ok($q$select billing.refresh_entitlements((select v from kv where k = 'ta')::uuid)$q$, '42501', null, 'cerrado: select billing.refresh_entitlements((select v from kv w');
insert into tap (line) select throws_ok($q$select billing.expire_courtesies()$q$, '42501', null, 'cerrado: select billing.expire_courtesies()');
insert into tap (line) select throws_ok($q$update roster.entitlements set max_athletes = 100$q$, '42501', null, 'cerrado: update roster.entitlements set max_athletes = 100');
insert into tap (line) select throws_ok($q$update training.entitlements set max_workouts = null$q$, '42501', null, 'cerrado: update training.entitlements set max_workouts = null');
insert into tap (line) select throws_ok($q$select roster.set_relationship_status(gen_random_uuid(), 'active')$q$, '42501', null, 'cerrado: select roster.set_relationship_status(gen_random_uuid()');
insert into tap (line) select throws_ok($q$select roster.on_entitlements_changed(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'cerrado: select roster.on_entitlements_changed(gen_random_uuid()');
insert into tap (line) select throws_ok($q$select training.on_entitlements_changed(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'cerrado: select training.on_entitlements_changed(gen_random_uuid');
insert into tap (line) select throws_ok($q$select billing.on_coach_role_granted(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'cerrado: select billing.on_coach_role_granted(gen_random_uuid(),');
insert into tap (line) select throws_ok($q$select training.check_plan(null)$q$, '42501', null, 'cerrado: select training.check_plan(null)');

select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$update billing.plans set price_month_cents = 1$q$, '42501', null, 'ni el admin escribe directo');
insert into tap (line) select lives_ok($q$select identity.deactivate_user('00000000-0000-4000-8000-0000000000d1')$q$, 'admin desactiva a A');

select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select roster.choose_active_athletes(array['00000000-0000-4000-8000-0000000000d4']::uuid[])$q$, '42501', 'No autorizado', 'desactivado no elige');
insert into tap (line) select throws_ok($q$select roster.unfreeze_athlete('00000000-0000-4000-8000-0000000000d5')$q$, '42501', 'No autorizado', 'desactivado no activa');

select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select 1 from billing.plans$q$, '42501', null, 'anon: select 1 from billing.plans');
insert into tap (line) select throws_ok($q$select 1 from billing.entitlements$q$, '42501', null, 'anon: select 1 from billing.entitlements');
insert into tap (line) select throws_ok($q$select 1 from billing.courtesies$q$, '42501', null, 'anon: select 1 from billing.courtesies');
insert into tap (line) select throws_ok($q$select billing.grant_courtesy(gen_random_uuid(), 'pro', now())$q$, '42501', null, 'anon: select billing.grant_courtesy(gen_random_uuid(), ');
insert into tap (line) select throws_ok($q$select billing.end_courtesy(gen_random_uuid())$q$, '42501', null, 'anon: select billing.end_courtesy(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select roster.choose_active_athletes(null)$q$, '42501', null, 'anon: select roster.choose_active_athletes(null)');
insert into tap (line) select throws_ok($q$select roster.unfreeze_athlete(gen_random_uuid())$q$, '42501', null, 'anon: select roster.unfreeze_athlete(gen_random_uuid())');

select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('billing', 'roster', 'training') and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no ejecuta nada');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'billing' and c.relkind = 'r' and not c.relrowsecurity), 0, 'toda tabla tiene RLS');
insert into tap (line) select is((select count(*)::int from pg_policies where schemaname = 'billing' and (cmd <> 'SELECT' or qual = 'true')), 0, 'sin policies de escritura ni abiertas');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
