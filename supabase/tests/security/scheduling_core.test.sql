-- Matriz de acceso de la migración 13 (docs/security/access-matrix.md).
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
insert into tap (line) select plan(190);

reset role;
select tests.act_as_postgres();
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'ka@example.test', '{"full_name":"UA"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'kb@example.test', '{"full_name":"UB"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'kc@example.test', '{"full_name":"UC"}'),
  ('00000000-0000-4000-8000-0000000000d4', 'kd@example.test', '{"full_name":"UD"}'),
  ('00000000-0000-4000-8000-0000000000d5', 'ke@example.test', '{"full_name":"UE"}'),
  ('00000000-0000-4000-8000-0000000000d6', 'kf@example.test', '{"full_name":"UF"}'),
  ('00000000-0000-4000-8000-0000000000d7', 'kg@example.test', '{"full_name":"UG"}'),
  ('00000000-0000-4000-8000-0000000000d8', 'kh@example.test', '{"full_name":"UH"}'),
  ('00000000-0000-4000-8000-0000000000d9', 'km@example.test', '{"full_name":"UM"}');
insert into identity.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000d9', 'admin');
create temp table kv (k text primary key, v text);
grant all on kv to public;
insert into kv select 'd' || o, (date_trunc('week', now() at time zone 'America/Mexico_City')::date + 7 + o)::text from generate_series(-9, 40) o;
insert into kv select 't' || o || '_' || m, (((date_trunc('week', now() at time zone 'America/Mexico_City')::date + 7 + o) + make_interval(mins => m)) at time zone 'America/Mexico_City')::text from unnest(array[-9, 0, 1, 2, 7]) o cross join unnest(array[300, 360, 420, 600, 630, 660, 960, 1020, 1380]) m;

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

-- configurar

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.save_location('60000000-0000-4000-8000-000000000001', 'Gimnasio', 'Calle 1', 'Atrás')$q$, 'PT402', null, 'sin plan no configura');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.save_location('60000000-0000-4000-8000-000000000001', 'Gimnasio', 'Calle 1', 'Atrás')$q$, '42501', 'No autorizado', 'atleta no toca lugares');
insert into tap (line) select throws_ok($q$select scheduling.save_availability('[]')$q$, '42501', 'No autorizado', 'atleta no toca horarios');
insert into tap (line) select throws_ok($q$select scheduling.set_day_off(current_date, true)$q$, '42501', 'No autorizado', 'atleta no toca días libres');
insert into tap (line) select throws_ok($q$select scheduling.save_booking_settings(0::smallint, 0::smallint, null, 4::smallint)$q$, '42501', 'No autorizado', 'atleta no toca reglas');
insert into tap (line) select throws_ok($q$select scheduling.save_appointment_type('60000000-0000-4000-8000-000000000011', 'x', 60::smallint, 'video')$q$, '42501', 'No autorizado', 'atleta no toca tipos');
insert into tap (line) select throws_ok($q$select scheduling.create_appointment('60000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 't0_600')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001', null, 1)$q$, '42501', 'No autorizado', 'atleta no toca agenda');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'starter', now() + interval '30 days');
select billing.grant_courtesy((select v from kv where k = 'tb')::uuid, 'starter', now() + interval '30 days');

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into kv select 'code', (select code from roster.create_invite_code('x'))::text;
insert into kv select 'code2', (select code from roster.create_invite_code('y'))::text;

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'code'));

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
select roster.join_with_invite_code((select v from kv where k = 'code2'));

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select lives_ok($q$select scheduling.save_location('60000000-0000-4000-8000-000000000001', 'Gimnasio', 'Calle 1', 'Atrás')$q$, 'coach guarda un lugar');
select scheduling.save_location('60000000-0000-4000-8000-000000000001', 'Gimnasio', 'Calle 1', 'Atrás');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
select scheduling.save_location('60000000-0000-4000-8000-000000000002', 'GymB', 'Calle 1', 'Atrás');
insert into tap (line) select throws_ok($q$select scheduling.save_location('60000000-0000-4000-8000-000000000001', 'Gimnasio', 'Calle 1', 'Atrás')$q$, '22023', null, 'B no edita el lugar de A');
insert into tap (line) select throws_ok($q$select scheduling.save_availability('[{"weekday":1,"start_min":540,"end_min":600,"location_id":"60000000-0000-4000-8000-000000000001"}]')$q$, '22023', null, 'B no usa el lugar de A');
insert into tap (line) select is((select count(*)::int from scheduling.locations), 1, 'B solo ve sus lugares');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.save_availability((select jsonb_agg(x) from generate_series(1, 7) d cross join lateral (values (jsonb_build_object('weekday', d, 'start_min', 540, 'end_min', 780, 'location_id', '60000000-0000-4000-8000-000000000001')), (jsonb_build_object('weekday', d, 'start_min', 960, 'end_min', 1140))) r(x)));
insert into tap (line) select throws_ok($q$select scheduling.save_availability('[{"weekday":1,"start_min":540,"end_min":660},{"weekday":1,"start_min":600,"end_min":720}]')$q$, '22023', null, 'horarios encimados');
insert into tap (line) select throws_ok($q$select scheduling.save_availability('[{"weekday":8,"start_min":540,"end_min":600}]')$q$, '22023', null, 'día 8');
insert into tap (line) select is((select count(*)::int from scheduling.availability_rules), 14, 'uno malo no borra los buenos');
select scheduling.save_appointment_type('60000000-0000-4000-8000-000000000011', 'Entrenamiento', 60::smallint, 'in_person');
select scheduling.save_appointment_type('60000000-0000-4000-8000-000000000012', 'Seguimiento', 30::smallint, 'video', 'athletes', false, 1::smallint, 1::smallint, 'month');
select scheduling.save_appointment_type('60000000-0000-4000-8000-000000000013', 'Cita inicial', 30::smallint, 'video', 'athletes', false, 1::smallint, 1::smallint, 'once');
select scheduling.save_booking_settings(0::smallint, 0::smallint, null, 4::smallint);
select coaching.update_my_contact(p_video_room_url => 'https://meet.google.com/abc');

-- coach que no es pública: solo sus atletas

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from scheduling.appointment_types), 0, 'ajeno no ve tipos, ni el abierto');
insert into tap (line) select throws_ok($q$select count(*)::int from scheduling.free_slots('60000000-0000-4000-8000-000000000013', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd0')::date)$q$, '42501', 'No autorizado', 'ajeno no ve horas');
insert into tap (line) select throws_ok($q$select scheduling.book_appointment('60000000-0000-4000-8000-000000000140', '60000000-0000-4000-8000-000000000013', (select v from kv where k = 't0_960')::timestamptz)$q$, '42501', 'No autorizado', 'ajeno no reserva');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select count(*)::int from scheduling.free_slots('60000000-0000-4000-8000-000000000013', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd0')::date)$q$, '42501', 'No autorizado', 'otro coach no ve horas');

-- cerrado de inicio: solo la coach agenda (migración 28)

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.save_appointment_type('60000000-0000-4000-8000-000000000014', 'Nueva', 30::smallint, 'video', 'anyone')$q$, '22023', null, 'ya no hay tipos para gente nueva');
insert into tap (line) select is((select count(*)::int from scheduling.athlete_access where can_book), 0, 'nadie puede reservar de inicio');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from scheduling.appointment_types), 0, 'sin permiso no ve tipos');
insert into tap (line) select throws_ok($q$select count(*)::int from scheduling.free_slots('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd0')::date)$q$, '42501', null, 'sin permiso no ve horas');
insert into tap (line) select throws_ok($q$select scheduling.book_appointment('60000000-0000-4000-8000-000000000100', '60000000-0000-4000-8000-000000000011', (select v from kv where k = 't0_600')::timestamptz)$q$, '42501', null, 'sin permiso no reserva');
insert into tap (line) select throws_ok($q$select scheduling.set_athlete_booking(array['00000000-0000-4000-8000-0000000000d3']::uuid[], true)$q$, '42501', null, 'la atleta no se da permiso');
insert into tap (line) select is((select count(*)::int from scheduling.athlete_access), 1, 'la atleta solo ve su permiso');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.set_athlete_booking(array['00000000-0000-4000-8000-0000000000d3']::uuid[], true)$q$, '42501', null, 'B no abre a la atleta de A');
insert into tap (line) select is((select count(*)::int from scheduling.athlete_access), 0, 'B no ve los permisos de A');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select scheduling.set_athlete_booking(array['00000000-0000-4000-8000-0000000000d3']::uuid[], true)$q$, '42501', null, 'admin no abre');
insert into tap (line) select is((select count(*)::int from scheduling.athlete_access), 0, 'admin no ve permisos');

reset role;
select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select scheduling.set_athlete_booking(array['00000000-0000-4000-8000-0000000000d3']::uuid[], true)$q$, '42501', null, 'sin sesión no abre');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.set_athlete_booking(array['00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d5']::uuid[], true)$q$, '42501', null, 'uno ajeno en la lista: no abre ninguno');
insert into tap (line) select is((select count(*)::int from scheduling.athlete_access where can_book), 0, 'y no quedó ninguno');
insert into tap (line) select throws_ok($q$select scheduling.set_athlete_booking('{}', true)$q$, '22023', null, 'lista vacía');
select scheduling.set_athlete_booking(array['00000000-0000-4000-8000-0000000000d3']::uuid[], true);
select scheduling.set_athlete_booking(array['00000000-0000-4000-8000-0000000000d3']::uuid[], true);
insert into tap (line) select is((select count(*)::int from scheduling.athlete_access where can_book), 1, 'abre a una');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select count(*)::int from scheduling.free_slots('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd0')::date)$q$, '42501', null, 'a la otra atleta sigue cerrado');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.set_athlete_booking(array['00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d4']::uuid[], true);
insert into tap (line) select is((select count(*)::int from scheduling.athlete_access where can_book), 2, 'abre a varias');

-- reservar

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from scheduling.appointment_types), 3, 'atleta ve los tipos');
insert into tap (line) select is((select count(*)::int from scheduling.free_slots('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd0')::date)), 7, 'horas libres');
insert into tap (line) select is((select (select count(*) from scheduling.availability_rules)::int + (select count(*) from scheduling.locations)::int + (select count(*) from scheduling.booking_settings)::int), 0, 'no ve horarios, direcciones ni reglas');
insert into tap (line) select throws_ok($q$select * from scheduling.free_slots('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd40')::date)$q$, '22023', null, 'pide de más');
insert into tap (line) select is((select scheduling.book_appointment('60000000-0000-4000-8000-000000000101', '60000000-0000-4000-8000-000000000011', (select v from kv where k = 't0_600')::timestamptz)), 'scheduled', 'reserva');
insert into tap (line) select is((select scheduling.book_appointment('60000000-0000-4000-8000-000000000101', '60000000-0000-4000-8000-000000000011', (select v from kv where k = 't0_600')::timestamptz)), 'scheduled', 'reintento');
insert into tap (line) select is((select count(*)::int from scheduling.appointments), 1, 'una sola');
insert into tap (line) select throws_ok($q$select scheduling.book_appointment('60000000-0000-4000-8000-000000000102', '60000000-0000-4000-8000-000000000011', (select v from kv where k = 't1_600')::timestamptz)$q$, '54000', null, 'límite de 1 a la semana');
insert into tap (line) select is((select scheduling.bookings_left('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd1')::date)), 0, 'le quedan 0');
insert into tap (line) select is((select scheduling.bookings_left('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd7')::date)), 1, 'otra semana sí');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from scheduling.free_slots('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd0')::date)), 4, 'se quitan las horas que chocan');
insert into tap (line) select is((select count(*)::int from scheduling.free_slots('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd0')::date, '60000000-0000-4000-8000-000000000101')), 4, 'ignorar una cita ajena no la revela');
insert into tap (line) select throws_ok($q$select scheduling.book_appointment('60000000-0000-4000-8000-000000000103', '60000000-0000-4000-8000-000000000011', (select v from kv where k = 't0_600')::timestamptz)$q$, 'PT409', null, 'hora ocupada');
insert into tap (line) select throws_ok($q$select scheduling.book_appointment('60000000-0000-4000-8000-000000000103', '60000000-0000-4000-8000-000000000011', (select v from kv where k = 't0_1380')::timestamptz)$q$, 'PT409', null, 'fuera de horario');
insert into tap (line) select throws_ok($q$select scheduling.book_appointment('60000000-0000-4000-8000-000000000103', '60000000-0000-4000-8000-000000000011', (select v from kv where k = 't-9_600')::timestamptz)$q$, 'PT409', null, 'hora pasada');
insert into tap (line) select throws_ok($q$select scheduling.book_appointment('60000000-0000-4000-8000-000000000101', '60000000-0000-4000-8000-000000000011', (select v from kv where k = 't0_660')::timestamptz)$q$, '22023', null, 'id de otra persona');
insert into tap (line) select is((select count(*)::int from scheduling.appointments), 0, 'no ve citas de otros');
insert into tap (line) select throws_ok($q$select scheduling.cancel_appointment('60000000-0000-4000-8000-000000000101', false)$q$, '42501', 'No autorizado', 'no cancela la de otro');
insert into tap (line) select throws_ok($q$select scheduling.confirm_appointment('60000000-0000-4000-8000-000000000101')$q$, '42501', 'No autorizado', 'no confirma la de otro');
insert into tap (line) select throws_ok($q$select scheduling.change_appointment('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz)$q$, '42501', 'No autorizado', 'no mueve la de otro');
insert into tap (line) select is((select count(*)::int from scheduling.get_appointment_place('60000000-0000-4000-8000-000000000101')), 0, 'no ve la dirección de otra cita');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select address from scheduling.get_appointment_place('60000000-0000-4000-8000-000000000101')), 'Calle 1', 've la dirección de su cita');
select scheduling.confirm_appointment('60000000-0000-4000-8000-000000000101');
insert into tap (line) select is((select status from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'), 'confirmed', 'confirma');
insert into tap (line) select throws_ok($q$select scheduling.change_appointment('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz)$q$, '22023', null, 'puede reservar pero no mover');
insert into tap (line) select throws_ok($q$select scheduling.set_athlete_booking(array['00000000-0000-4000-8000-0000000000d3']::uuid[], true, true)$q$, '42501', null, 'ni se da permiso de mover');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.set_athlete_booking(array['00000000-0000-4000-8000-0000000000d3']::uuid[], true, true)$q$, '42501', null, 'B no le permite mover');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.set_athlete_booking(array['00000000-0000-4000-8000-0000000000d3']::uuid[], false, true)$q$, '22023', null, 'mover sin reservar no existe');
select scheduling.set_athlete_booking(array['00000000-0000-4000-8000-0000000000d3']::uuid[], true, true);

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.change_appointment('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_1380')::timestamptz)$q$, 'PT409', null, 'no pide una hora en que la coach no atiende');
insert into tap (line) select is((select scheduling.change_appointment('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz)), 'move_requested', 'pide el cambio');
insert into tap (line) select is((select scheduling.change_appointment('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz)), 'move_requested', 'reintento');
insert into tap (line) select is((select starts_at from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'), (select v from kv where k = 't0_600')::timestamptz, 'la cita sigue a su hora');
insert into tap (line) select is((select status from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'), 'confirmed', 'y sigue confirmada');
insert into tap (line) select throws_ok($q$select scheduling.respond_move('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz, true)$q$, '42501', null, 'la atleta no se confirma sola');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.respond_move('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz, true)$q$, '42501', null, 'otro atleta no confirma');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.respond_move('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz, true)$q$, '42501', null, 'B no confirma lo de A');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$select scheduling.respond_move('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz, true)$q$, '42501', null, 'admin no confirma');

reset role;
select tests.act_as_anon();
insert into tap (line) select throws_ok($q$select scheduling.respond_move('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz, true)$q$, '42501', null, 'sin sesión no confirma');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.respond_move('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_720')::timestamptz, true)$q$, '22023', null, 'no acepta una hora distinta de la que vio');
select scheduling.respond_move('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz, false);
insert into tap (line) select is((select starts_at from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'), (select v from kv where k = 't0_600')::timestamptz, 'rechazado: sigue a su hora');
insert into tap (line) select is((select move_starts_at from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'), null::timestamptz, 'rechazado: ya no está pendiente');
insert into tap (line) select throws_ok($q$select scheduling.respond_move('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz, true)$q$, '22023', null, 'rechazado: no se acepta después');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select scheduling.change_appointment('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz);
insert into tap (line) select is((select scheduling.change_appointment('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_600')::timestamptz)), 'confirmed', 'la misma hora retira el cambio');
insert into tap (line) select is((select move_starts_at from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'), null::timestamptz, 'retirado');
select scheduling.change_appointment('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz);

reset role;
select tests.act_as_postgres();
update scheduling.appointments set move_expires_at = now() where id = '60000000-0000-4000-8000-000000000101';

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.respond_move('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz, true)$q$, '22023', null, 'vencido no se acepta');

reset role;
select tests.act_as_postgres();
select scheduling.expire_requests();
insert into tap (line) select is((select starts_at from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'), (select v from kv where k = 't0_600')::timestamptz, 'vencido: sigue a su hora');
insert into tap (line) select is((select move_starts_at from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'), null::timestamptz, 'vencido: se limpia');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select scheduling.change_appointment('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz);

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.create_appointment('60000000-0000-4000-8000-000000000116', '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 't0_660')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001', null, 1);
insert into tap (line) select throws_ok($q$select scheduling.respond_move('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz, true)$q$, '23505', null, 'si ya puso otra cita ahí, no se mueve');
select scheduling.cancel_appointment('60000000-0000-4000-8000-000000000116', false);
select scheduling.respond_move('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_660')::timestamptz, true);
insert into tap (line) select is((select starts_at from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'), (select v from kv where k = 't0_660')::timestamptz, 'confirmado: cambia de hora');
insert into tap (line) select is((select move_starts_at from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'), null::timestamptz, 'confirmado: ya no está pendiente');
insert into tap (line) select is((select location_id from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'), '60000000-0000-4000-8000-000000000001'::uuid, 'en el lugar de ese horario');

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();
insert into tap (line) select is((select string_agg(split_part(title, ' ', 2) || ' ' || split_part(title, ' ', 3), ',' order by created_at, title) from notifications.notices where title like '%mover su cita' and user_id = '00000000-0000-4000-8000-0000000000d1' having count(*) > 0), 'quiere mover,quiere mover,quiere mover,quiere mover', 'la coach se entera de cada cambio pedido');
insert into tap (line) select is((select string_agg(t, ',' order by t) from (select distinct regexp_replace(title, '^\S+ ', '') as t from notifications.notices where user_id = '00000000-0000-4000-8000-0000000000d3' and title ~ 'tu cambio|esa hora') x), 'confirmó tu cambio,no contestó tu cambio,no puede a esa hora', 'la atleta se entera de cada respuesta');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select scheduling.book_appointment('60000000-0000-4000-8000-000000000104', '60000000-0000-4000-8000-000000000012', (select v from kv where k = 't0_960')::timestamptz)), 'requested', 'pide una que se acepta');
insert into tap (line) select is((select count(*)::int from scheduling.get_appointment_place('60000000-0000-4000-8000-000000000104')), 0, 'sin aceptar no ve el enlace');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.book_appointment('60000000-0000-4000-8000-000000000105', '60000000-0000-4000-8000-000000000012', (select v from kv where k = 't0_960')::timestamptz)$q$, 'PT409', null, 'la solicitud aparta la hora');

reset role;
select tests.act_as_postgres();
update scheduling.appointments set expires_at = now() where id = '60000000-0000-4000-8000-000000000104';

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.respond_appointment('60000000-0000-4000-8000-000000000104', true)$q$, '22023', null, 'vencida no se acepta');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select scheduling.book_appointment('60000000-0000-4000-8000-000000000105', '60000000-0000-4000-8000-000000000012', (select v from kv where k = 't0_960')::timestamptz)), 'requested', 'vencida libera la hora');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.respond_appointment('60000000-0000-4000-8000-000000000105', true)$q$, '42501', 'No autorizado', 'B no acepta lo de A');
insert into tap (line) select throws_ok($q$select scheduling.cancel_appointment('60000000-0000-4000-8000-000000000105', false)$q$, '42501', 'No autorizado', 'B no cancela lo de A');
insert into tap (line) select throws_ok($q$select scheduling.move_appointment('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_600')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001')$q$, '42501', 'No autorizado', 'B no mueve lo de A');
insert into tap (line) select throws_ok($q$select scheduling.create_appointment('60000000-0000-4000-8000-000000000120', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 't0_600')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000002', null, 1)$q$, '42501', 'No autorizado', 'B no agenda con lo de A');
insert into tap (line) select is((select count(*)::int from scheduling.appointments), 0, 'B no ve citas de A');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.respond_appointment('60000000-0000-4000-8000-000000000105', true);
insert into tap (line) select throws_ok($q$select scheduling.respond_appointment('60000000-0000-4000-8000-000000000105', true)$q$, '22023', null, 'no se acepta dos veces');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select is((select video_url from scheduling.get_appointment_place('60000000-0000-4000-8000-000000000105')), 'https://meet.google.com/abc', 'aceptada: ve el enlace');

-- la coach agenda

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.create_appointment('60000000-0000-4000-8000-000000000110', '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 't0_660')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001', null, 1)$q$, '23505', null, 'no se encima');
insert into tap (line) select throws_ok($q$select scheduling.create_appointment('60000000-0000-4000-8000-000000000110', '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 't0_600')::timestamptz, 60, 'in_person', null, null, 1)$q$, '22023', null, 'presencial sin lugar');
insert into tap (line) select throws_ok($q$select scheduling.create_appointment('60000000-0000-4000-8000-000000000110', '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 't1_600')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000002', null, 1)$q$, 'P0002', null, 'lugar de B');
insert into tap (line) select throws_ok($q$select scheduling.create_appointment('60000000-0000-4000-8000-000000000110', '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 't1_600')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001', null, 27)$q$, '22023', null, '27 semanas');
insert into tap (line) select throws_ok($q$select scheduling.create_appointment('60000000-0000-4000-8000-000000000110', '00000000-0000-4000-8000-0000000000d5', (select v from kv where k = 't1_600')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001', null, 1)$q$, '42501', 'No autorizado', 'no agenda a quien no es su atleta');
insert into tap (line) select is((select scheduling.create_appointment('60000000-0000-4000-8000-000000000110', '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 't1_360')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001', null, 4)), 4, 'repite 4 semanas');
select scheduling.create_appointment('60000000-0000-4000-8000-000000000110', '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 't1_360')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001', null, 4);
insert into tap (line) select is((select count(*)::int from scheduling.appointments where series_id = '60000000-0000-4000-8000-000000000110'), 4, 'reintento no duplica');
insert into tap (line) select throws_ok($q$select scheduling.create_appointment('60000000-0000-4000-8000-000000000111', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 't1_360')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001', null, 2)$q$, '23505', null, 'si una choca no se guarda ninguna');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.change_appointment('60000000-0000-4000-8000-000000000110', (select v from kv where k = 't2_600')::timestamptz)$q$, '22023', null, 'no mueve la que puso la coach');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.create_appointment('60000000-0000-4000-8000-000000000115', '00000000-0000-4000-8000-0000000000d4', (select v from kv where k = 't2_360')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000011', 1);

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d4', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.change_appointment('60000000-0000-4000-8000-000000000115', (select v from kv where k = 't2_600')::timestamptz)$q$, '22023', null, 'ni con tipo y agenda abierta');
insert into tap (line) select lives_ok($q$select scheduling.cancel_appointment('60000000-0000-4000-8000-000000000115', false)$q$, 'pero avisa que no puede ir');
select scheduling.confirm_appointment('60000000-0000-4000-8000-000000000110');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.move_appointment('60000000-0000-4000-8000-000000000110', (select v from kv where k = 't1_420')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001');
insert into tap (line) select is((select status from scheduling.appointments where id = '60000000-0000-4000-8000-000000000110'), 'scheduled', 'al mover se confirma otra vez');
select scheduling.cancel_appointment('60000000-0000-4000-8000-000000000110', true);
insert into tap (line) select is((select count(*)::int from scheduling.appointments where series_id = '60000000-0000-4000-8000-000000000110' and status = 'cancelled'), 4, 'cancela la serie');

-- tarde
select scheduling.save_appointment_type('60000000-0000-4000-8000-000000000011', 'Entrenamiento', 60::smallint, 'in_person', 'athletes', true, 168::smallint);

reset role;
select tests.act_as_postgres();
update scheduling.appointments set starts_at = starts_at - interval '7 days' + (now() - date_trunc('week', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City'), ends_at = ends_at - interval '7 days' + (now() - date_trunc('week', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City') where id = '60000000-0000-4000-8000-000000000101';

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.change_appointment('60000000-0000-4000-8000-000000000101', (select v from kv where k = 't0_600')::timestamptz)$q$, '22023', null, 'fuera de plazo no cambia');
select scheduling.cancel_appointment('60000000-0000-4000-8000-000000000101', false);
insert into tap (line) select is((select late_cancel || cancelled_by from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'), 'trueathlete', 'cancela tarde y queda marcado');
insert into tap (line) select is((select scheduling.bookings_left('60000000-0000-4000-8000-000000000011', (select (starts_at at time zone 'America/Mexico_City')::date from scheduling.appointments where id = '60000000-0000-4000-8000-000000000101'))), 0, 'y cuenta en su límite');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.set_athlete_limit('60000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-0000000000d5', 3::smallint)$q$, '42501', 'No autorizado', 'excepción a un desconocido');
select scheduling.set_athlete_limit('60000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-0000000000d3', 3::smallint);
select scheduling.save_appointment_type('60000000-0000-4000-8000-000000000011', 'Entrenamiento', 60::smallint, 'in_person', 'athletes', true, 0::smallint);

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select scheduling.bookings_left('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd7')::date)), 3, 'la excepción da 3');
insert into tap (line) select is((select count(*)::int from scheduling.athlete_limits), 0, 'el atleta no lee excepciones');

-- coach pública

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select coaching.update_my_coach_profile(p_slug => 'prueba-citas-a', p_brand_name => 'Ana');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select coaching.list_coach((select v from kv where k = 'ta')::uuid);

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from scheduling.appointment_types), 0, 'gente nueva no ve tipos, aunque la coach sea pública');
insert into tap (line) select throws_ok($q$select scheduling.book_appointment('60000000-0000-4000-8000-000000000140', '60000000-0000-4000-8000-000000000013', (select v from kv where k = 't0_1020')::timestamptz)$q$, '42501', null, 'gente nueva no reserva');

reset role;
select tests.act_as_postgres();
-- una pedida antes de este cambio sigue su curso
insert into scheduling.appointments (id, tenant_id, athlete_user_id, type_id, title, kind, starts_at, ends_at, booked_by, as_guest, status, expires_at)
  select '60000000-0000-4000-8000-000000000140', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d5', '60000000-0000-4000-8000-000000000013', 'Cita inicial', 'video', (select v from kv where k = 't0_1020')::timestamptz, (select v from kv where k = 't0_1020')::timestamptz + interval '30 minutes', 'athlete', true, 'requested', now() + interval '10 minutes';
select scheduling.emit('AppointmentRequested', a, 'athlete') from scheduling.appointments a where id = '60000000-0000-4000-8000-000000000140';

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from identity.list_my_requesters()), 1, 'la coach ve su nombre');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d2', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from identity.list_my_requesters()), 0, 'otro coach no');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.respond_appointment('60000000-0000-4000-8000-000000000140', false);

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from identity.list_my_requesters()), 0, 'rechazada: ya no lo ve');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
reset role;
select tests.act_as_postgres();
insert into scheduling.appointments (id, tenant_id, athlete_user_id, type_id, title, kind, starts_at, ends_at, booked_by, as_guest, status, expires_at)
  select '60000000-0000-4000-8000-000000000141', (select v from kv where k = 'ta')::uuid, '00000000-0000-4000-8000-0000000000d5', '60000000-0000-4000-8000-000000000013', 'Cita inicial', 'video', (select v from kv where k = 't0_1020')::timestamptz, (select v from kv where k = 't0_1020')::timestamptz + interval '30 minutes', 'athlete', true, 'requested', now() + interval '10 minutes';

-- reglas

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.save_booking_settings(0::smallint, 0::smallint, 1::smallint, 4::smallint);

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from scheduling.free_slots('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd0')::date)), 0, 'máximo al día');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.save_booking_settings(0::smallint, 0::smallint, null, 4::smallint);
select scheduling.set_day_off((select v from kv where k = 'd0')::date, true);

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from scheduling.free_slots('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd0')::date)), 0, 'día libre');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
select scheduling.set_day_off((select v from kv where k = 'd0')::date, false);

reset role;
select tests.act_as_postgres();
insert into scheduling.busy_blocks values ((select v from kv where k = 'ta')::uuid, (select v from kv where k = 't0_600')::timestamptz, (select v from kv where k = 't0_660')::timestamptz);

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select count(*)::int from scheduling.free_slots('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd0')::date)), 4, 'ocupado en otro calendario');
insert into tap (line) select is((select count(*)::int from scheduling.busy_blocks), 0, 'el atleta no ve lo ocupado');

-- congelar y terminar
insert into tap (line) select is((select scheduling.book_appointment('60000000-0000-4000-8000-000000000150', '60000000-0000-4000-8000-000000000011', (select v from kv where k = 't7_600')::timestamptz)), 'scheduled', 'cita futura');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.end_courtesy((select v from kv where k = 'ta')::uuid);

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select status from scheduling.appointments where id = '60000000-0000-4000-8000-000000000150'), 'scheduled', 'sin plan la cita sigue');
insert into tap (line) select throws_ok($q$select count(*)::int from scheduling.free_slots('60000000-0000-4000-8000-000000000011', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd0')::date)$q$, '42501', 'No autorizado', 'congelado no ve horas');
insert into tap (line) select throws_ok($q$select scheduling.book_appointment('60000000-0000-4000-8000-000000000151', '60000000-0000-4000-8000-000000000011', (select v from kv where k = 't0_660')::timestamptz)$q$, '42501', 'No autorizado', 'congelado no reserva');
insert into tap (line) select is((select count(*)::int from scheduling.get_appointment_place('60000000-0000-4000-8000-000000000150')), 1, 'conserva la dirección');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.create_appointment('60000000-0000-4000-8000-000000000152', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 't2_600')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001', null, 1)$q$, 'PT402', null, 'coach sin plan no agenda');
insert into tap (line) select throws_ok($q$select scheduling.move_appointment('60000000-0000-4000-8000-000000000150', (select v from kv where k = 't2_600')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001')$q$, 'PT402', null, 'ni mueve');
insert into tap (line) select lives_ok($q$select scheduling.cancel_appointment('60000000-0000-4000-8000-000000000150', false)$q$, 'pero sí cancela');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
select billing.grant_courtesy((select v from kv where k = 'ta')::uuid, 'starter', now() + interval '30 days');

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select scheduling.book_appointment('60000000-0000-4000-8000-000000000153', '60000000-0000-4000-8000-000000000011', (select v from kv where k = 't7_600')::timestamptz)), 'scheduled', 'vuelve el plan: reserva');

reset role;
select tests.act_as_postgres();
insert into kv select 'rel', (select id from roster.coaching_relationships where athlete_user_id = '00000000-0000-4000-8000-0000000000d3')::text;

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
select roster.end_relationship((select v from kv where k = 'rel')::uuid);

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d3', '{"aal":"aal1"}');
insert into tap (line) select is((select status || cancelled_by from scheduling.appointments where id = '60000000-0000-4000-8000-000000000153'), 'cancelledsystem', 'terminar cancela sus citas');

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from scheduling.athlete_access where athlete_user_id = '00000000-0000-4000-8000-0000000000d3' and (can_book or can_move)), 0, 'terminar cierra el permiso');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select is((select count(*)::int from scheduling.appointments), 0, 'admin no ve citas');
select identity.deactivate_user('00000000-0000-4000-8000-0000000000d5');

reset role;
select tests.act_as_postgres();
select ops.dispatch_events();
select ops.dispatch_events();

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d5', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$select scheduling.book_appointment('60000000-0000-4000-8000-000000000160', '60000000-0000-4000-8000-000000000013', (select v from kv where k = 't7_960')::timestamptz)$q$, '42501', 'No autorizado', 'desactivado no reserva');

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select status from scheduling.appointments where id = '60000000-0000-4000-8000-000000000141'), 'cancelled', 'cuenta desactivada: se cancela');
insert into tap (line) select throws_ok($q$insert into scheduling.appointments (id, tenant_id, athlete_user_id, title, kind, starts_at, ends_at, booked_by, status) select gen_random_uuid(), tenant_id, athlete_user_id, 'x', 'video', starts_at, ends_at, 'coach', 'scheduled' from scheduling.appointments where id = '60000000-0000-4000-8000-000000000105'$q$, '23P01', null, 'la tabla misma impide encimar');

-- cerrado

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d1', '{"aal":"aal1"}');
insert into tap (line) select throws_ok($q$insert into scheduling.appointments (id) values (gen_random_uuid())$q$, '42501', null, 'coach cerrado: insert into scheduling.appointments (id) values (g');
insert into tap (line) select throws_ok($q$update scheduling.appointments set status = 'confirmed'$q$, '42501', null, 'coach cerrado: update scheduling.appointments set status = confi');
insert into tap (line) select throws_ok($q$delete from scheduling.days_off$q$, '42501', null, 'coach cerrado: delete from scheduling.days_off');
insert into tap (line) select throws_ok($q$update scheduling.coaches set has_plan = true$q$, '42501', null, 'coach cerrado: update scheduling.coaches set has_plan = true');
insert into tap (line) select throws_ok($q$insert into scheduling.busy_blocks values (gen_random_uuid(), now(), now())$q$, '42501', null, 'coach cerrado: insert into scheduling.busy_blocks values (gen_ran');
insert into tap (line) select throws_ok($q$select 1 from scheduling.outbox$q$, '42501', null, 'coach cerrado: select 1 from scheduling.outbox');
insert into tap (line) select throws_ok($q$select 1 from scheduling.inbox$q$, '42501', null, 'coach cerrado: select 1 from scheduling.inbox');
insert into tap (line) select throws_ok($q$select scheduling.lock_my_agenda()$q$, '42501', null, 'coach cerrado: select scheduling.lock_my_agenda()');
insert into tap (line) select throws_ok($q$select scheduling.expire_requests()$q$, '42501', null, 'coach cerrado: select scheduling.expire_requests()');
insert into tap (line) select throws_ok($q$select scheduling.cancel_future(null, gen_random_uuid())$q$, '42501', null, 'coach cerrado: select scheduling.cancel_future(null, gen_random_u');
insert into tap (line) select throws_ok($q$select coaching.tenant_video_room(gen_random_uuid())$q$, '42501', null, 'coach cerrado: select coaching.tenant_video_room(gen_random_uuid(');
insert into tap (line) select throws_ok($q$select coaching.tenant_timezone(gen_random_uuid())$q$, '42501', null, 'coach cerrado: select coaching.tenant_timezone(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select scheduling.on_user_deactivated(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'coach cerrado: select scheduling.on_user_deactivated(gen_random_u');

reset role;
select tests.act_as('00000000-0000-4000-8000-0000000000d9', '{"aal":"aal2"}');
insert into tap (line) select throws_ok($q$insert into scheduling.appointments (id) values (gen_random_uuid())$q$, '42501', null, 'admin cerrado: insert into scheduling.appointments (id) values (g');
insert into tap (line) select throws_ok($q$update scheduling.appointments set status = 'confirmed'$q$, '42501', null, 'admin cerrado: update scheduling.appointments set status = confi');
insert into tap (line) select throws_ok($q$delete from scheduling.days_off$q$, '42501', null, 'admin cerrado: delete from scheduling.days_off');
insert into tap (line) select throws_ok($q$update scheduling.coaches set has_plan = true$q$, '42501', null, 'admin cerrado: update scheduling.coaches set has_plan = true');
insert into tap (line) select throws_ok($q$insert into scheduling.busy_blocks values (gen_random_uuid(), now(), now())$q$, '42501', null, 'admin cerrado: insert into scheduling.busy_blocks values (gen_ran');
insert into tap (line) select throws_ok($q$select 1 from scheduling.outbox$q$, '42501', null, 'admin cerrado: select 1 from scheduling.outbox');
insert into tap (line) select throws_ok($q$select 1 from scheduling.inbox$q$, '42501', null, 'admin cerrado: select 1 from scheduling.inbox');
insert into tap (line) select throws_ok($q$select scheduling.lock_my_agenda()$q$, '42501', null, 'admin cerrado: select scheduling.lock_my_agenda()');
insert into tap (line) select throws_ok($q$select scheduling.expire_requests()$q$, '42501', null, 'admin cerrado: select scheduling.expire_requests()');
insert into tap (line) select throws_ok($q$select scheduling.cancel_future(null, gen_random_uuid())$q$, '42501', null, 'admin cerrado: select scheduling.cancel_future(null, gen_random_u');
insert into tap (line) select throws_ok($q$select coaching.tenant_video_room(gen_random_uuid())$q$, '42501', null, 'admin cerrado: select coaching.tenant_video_room(gen_random_uuid(');
insert into tap (line) select throws_ok($q$select coaching.tenant_timezone(gen_random_uuid())$q$, '42501', null, 'admin cerrado: select coaching.tenant_timezone(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select scheduling.on_user_deactivated(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'admin cerrado: select scheduling.on_user_deactivated(gen_random_u');

select tests.act_as_anon();
insert into tap (line) select throws_ok($q$insert into scheduling.appointments (id) values (gen_random_uuid())$q$, '42501', null, 'anon: insert into scheduling.appointments (id) values (g');
insert into tap (line) select throws_ok($q$update scheduling.appointments set status = 'confirmed'$q$, '42501', null, 'anon: update scheduling.appointments set status = confi');
insert into tap (line) select throws_ok($q$delete from scheduling.days_off$q$, '42501', null, 'anon: delete from scheduling.days_off');
insert into tap (line) select throws_ok($q$update scheduling.coaches set has_plan = true$q$, '42501', null, 'anon: update scheduling.coaches set has_plan = true');
insert into tap (line) select throws_ok($q$insert into scheduling.busy_blocks values (gen_random_uuid(), now(), now())$q$, '42501', null, 'anon: insert into scheduling.busy_blocks values (gen_ran');
insert into tap (line) select throws_ok($q$select 1 from scheduling.outbox$q$, '42501', null, 'anon: select 1 from scheduling.outbox');
insert into tap (line) select throws_ok($q$select 1 from scheduling.inbox$q$, '42501', null, 'anon: select 1 from scheduling.inbox');
insert into tap (line) select throws_ok($q$select scheduling.lock_my_agenda()$q$, '42501', null, 'anon: select scheduling.lock_my_agenda()');
insert into tap (line) select throws_ok($q$select scheduling.expire_requests()$q$, '42501', null, 'anon: select scheduling.expire_requests()');
insert into tap (line) select throws_ok($q$select scheduling.cancel_future(null, gen_random_uuid())$q$, '42501', null, 'anon: select scheduling.cancel_future(null, gen_random_u');
insert into tap (line) select throws_ok($q$select coaching.tenant_video_room(gen_random_uuid())$q$, '42501', null, 'anon: select coaching.tenant_video_room(gen_random_uuid(');
insert into tap (line) select throws_ok($q$select coaching.tenant_timezone(gen_random_uuid())$q$, '42501', null, 'anon: select coaching.tenant_timezone(gen_random_uuid())');
insert into tap (line) select throws_ok($q$select scheduling.on_user_deactivated(gen_random_uuid(), 'x', null, '{}')$q$, '42501', null, 'anon: select scheduling.on_user_deactivated(gen_random_u');
insert into tap (line) select throws_ok($q$select count(*)::int from scheduling.appointments$q$, '42501', null, 'anon: select count(*)::int from scheduling.appointments');
insert into tap (line) select throws_ok($q$select count(*)::int from scheduling.appointment_types$q$, '42501', null, 'anon: select count(*)::int from scheduling.appointment_t');
insert into tap (line) select throws_ok($q$select count(*)::int from scheduling.free_slots('60000000-0000-4000-8000-000000000013', (select v from kv where k = 'd0')::date, (select v from kv where k = 'd0')::date)$q$, '42501', null, 'anon: select count(*)::int from scheduling.free_slots(6');
insert into tap (line) select throws_ok($q$select scheduling.book_appointment('60000000-0000-4000-8000-000000000170', '60000000-0000-4000-8000-000000000013', (select v from kv where k = 't0_960')::timestamptz)$q$, '42501', null, 'anon: select scheduling.book_appointment(60000000-0000-');
insert into tap (line) select throws_ok($q$select scheduling.cancel_appointment('60000000-0000-4000-8000-000000000105', false)$q$, '42501', null, 'anon: select scheduling.cancel_appointment(60000000-000');
insert into tap (line) select throws_ok($q$select scheduling.create_appointment('60000000-0000-4000-8000-000000000171', '00000000-0000-4000-8000-0000000000d3', (select v from kv where k = 't0_600')::timestamptz, 60, 'in_person', '60000000-0000-4000-8000-000000000001', null, 1)$q$, '42501', null, 'anon: select scheduling.create_appointment(60000000-000');

reset role;
select tests.act_as_postgres();
insert into tap (line) select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'scheduling' and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no ejecuta nada');
insert into tap (line) select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'scheduling' and c.relkind = 'r' and not c.relrowsecurity), 0, 'toda tabla tiene RLS');

select tests.act_as_postgres();
insert into tap (line) select * from finish();
select line from tap order by n;
rollback;
