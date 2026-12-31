-- Migración 28 · Las citas las pone el coach (ADR-085)
-- Reservar y mover quedan cerrados. El coach los abre a los atletas que quiera, y confirma cada cambio de hora.
-- La gente nueva manda solicitud para entrenar.

alter table scheduling.athlete_access add column if not exists can_book boolean not null default false;
alter table scheduling.athlete_access add column if not exists can_move boolean not null default false;
comment on column scheduling.athlete_access.can_book is 'El coach le dejó reservar. Al terminar la relación vuelve a false.';
comment on column scheduling.athlete_access.can_move is 'Además puede pedir mover las que él reservó. El coach confirma cada cambio.';
alter table scheduling.athlete_access drop constraint if exists athlete_access_move_check;
alter table scheduling.athlete_access add constraint athlete_access_move_check check (can_book or not can_move);

-- El cambio que pidió el atleta. Mientras el coach no lo confirme, la cita sigue a su hora.
alter table scheduling.appointments
  add column if not exists move_starts_at timestamptz,
  add column if not exists move_ends_at timestamptz,
  add column if not exists move_location_id uuid references scheduling.locations (id),
  add column if not exists move_location_name text,
  add column if not exists move_expires_at timestamptz;
comment on column scheduling.appointments.move_starts_at is 'Hora que pide el atleta. No aparta la hora nueva: se revisa al confirmar.';
alter table scheduling.appointments drop constraint if exists appointments_move_check;
alter table scheduling.appointments add constraint appointments_move_check check (
  num_nulls(move_starts_at, move_ends_at, move_expires_at) in (0, 3) and (move_starts_at is null or move_ends_at > move_starts_at));
create index if not exists appointments_moving_idx on scheduling.appointments (move_expires_at) where move_expires_at is not null;

-- Si la cita cambia de hora o ya no sigue en pie, el cambio pedido ya no aplica.
create or replace function scheduling.clear_move()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.starts_at <> old.starts_at or new.status not in ('scheduled', 'confirmed') then
    new.move_starts_at := null; new.move_ends_at := null; new.move_expires_at := null;
    new.move_location_id := null; new.move_location_name := null;
  end if;
  return new;
end;
$$;
create or replace trigger clear_move before update on scheduling.appointments for each row
  when (old.move_starts_at is not null) execute function scheduling.clear_move();

-- El coach ve a quién se lo abrió; el atleta, si puede.
drop policy if exists athlete_access_select on scheduling.athlete_access;
create policy athlete_access_select on scheduling.athlete_access for select to authenticated using (
  athlete_user_id = (select auth.uid())
  or tenant_id in (select c.tenant_id from scheduling.coaches c where c.coach_user_id = (select auth.uid())));

-- Los tipos solo sirven para reservar: sin permiso no se ven.
drop policy if exists appointment_types_select on scheduling.appointment_types;
create policy appointment_types_select on scheduling.appointment_types for select to authenticated using (
  tenant_id in (select c.tenant_id from scheduling.coaches c where c.coach_user_id = (select auth.uid()))
  or (deleted_at is null and tenant_id in (select a.tenant_id from scheduling.athlete_access a
    where a.athlete_user_id = (select auth.uid()) and a.status = 'active' and a.can_book)));

-- Ya no hay citas para gente nueva. Las pedidas antes siguen su curso.
update scheduling.appointment_types set audience = 'athletes' where audience <> 'athletes';
alter table scheduling.appointment_types drop constraint if exists appointment_types_audience_check;
alter table scheduling.appointment_types add constraint appointment_types_audience_check check (audience = 'athletes');


-- Cómo puede reservar quien llama: 'athlete' o null (no puede).
create or replace function scheduling.booking_role(p_type scheduling.appointment_types)
returns text language sql stable security definer set search_path = '' as $$
  select case when p_type.id is not null and p_type.deleted_at is null and identity.is_active_user() and c.has_plan
    and a.status = 'active' and a.can_book then 'athlete' end
  from scheduling.coaches c
  left join scheduling.athlete_access a on a.tenant_id = c.tenant_id and a.athlete_user_id = auth.uid()
  where c.tenant_id = p_type.tenant_id;
$$;

-- Qué puede hacer uno o varios de sus atletas activos: reservar y, aparte, pedir cambios. Sus citas no cambian.
create or replace function scheduling.set_athlete_booking(p_athlete_ids uuid[], p_can_book boolean, p_can_move boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
  v_ids    uuid[] := array(select distinct x from unnest(p_athlete_ids) x);
begin
  if p_can_book is null or p_can_move is null or (p_can_move and not p_can_book) or cardinality(v_ids) not between 1 and 500 then
    raise exception 'Revisa a quién y qué le permites' using errcode = '22023';
  end if;
  if (select count(*) from scheduling.athlete_access
      where tenant_id = v_tenant and athlete_user_id = any (v_ids) and status = 'active') <> cardinality(v_ids) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  update scheduling.athlete_access set can_book = p_can_book, can_move = p_can_move, updated_at = now()
  where tenant_id = v_tenant and athlete_user_id = any (v_ids) and (can_book, can_move) <> (p_can_book, p_can_move);
end;
$$;

-- Reemplaza la de la migración 13: el atleta pide mover la que él reservó, si el coach se lo permite. El coach confirma.
-- La misma hora de antes retira lo que había pedido.
create or replace function scheduling.change_appointment(p_id uuid, p_starts_at timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_type scheduling.appointment_types;
  v_row  scheduling.appointments;
  v_role text;
  v_slot record;
  v_ends timestamptz;
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not ops.check_rate_limit('scheduling.book:' || auth.uid()::text, 30, 3600) then
    raise exception 'Demasiados intentos. Intenta más tarde' using errcode = '54000';
  end if;
  perform 1 from scheduling.coaches c join scheduling.appointments a on a.tenant_id = c.tenant_id
  where a.id = p_id and a.athlete_user_id = auth.uid() for update of c;
  select * into v_row from scheduling.appointments where id = p_id and athlete_user_id = auth.uid() for update;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_row.starts_at = p_starts_at then
    update scheduling.appointments set move_starts_at = null, move_ends_at = null, move_expires_at = null,
      move_location_id = null, move_location_name = null, updated_at = now()
    where id = p_id and move_starts_at is not null;
    return v_row.status;
  end if;
  if v_row.status not in ('requested', 'scheduled', 'confirmed') or v_row.starts_at <= now()
     or (v_row.status = 'requested' and v_row.expires_at <= now()) then
    raise exception 'Esta cita ya no se puede cambiar' using errcode = '22023';
  end if;
  select * into v_type from scheduling.appointment_types where id = v_row.type_id;
  v_role := scheduling.booking_role(v_type);
  if v_role is null or v_row.booked_by <> 'athlete' or not exists (select 1 from scheduling.athlete_access a
      where a.tenant_id = v_row.tenant_id and a.athlete_user_id = auth.uid() and a.can_move) then
    raise exception 'Pídele el cambio a tu coach' using errcode = '22023';
  end if;
  if v_row.status <> 'requested' and v_row.starts_at - make_interval(hours => v_type.change_limit_hours) < now() then
    raise exception 'Ya pasó el plazo para cambiarla. Puedes cancelarla' using errcode = '22023';
  end if;
  if v_row.move_starts_at = p_starts_at and v_row.move_expires_at > now() then return 'move_requested'; end if;  -- reintento
  perform scheduling.expire_requests(v_row.tenant_id);
  -- Solo horas en que el coach atiende, con el lugar que puso para ese horario.
  select * into v_slot from scheduling.pick_slot(v_type, v_role, p_starts_at, p_id);
  v_ends := p_starts_at + make_interval(mins => v_type.duration_min);

  if v_row.status = 'requested' then  -- todavía no la aceptaba: cambia lo que pide
    update scheduling.appointments set starts_at = p_starts_at, ends_at = v_ends, kind = v_type.kind,
      location_id = v_slot.location_id, location_name = v_slot.location_name,
      expires_at = least(now() + interval '24 hours', p_starts_at), updated_at = now()
    where id = p_id returning * into v_row;
    perform scheduling.emit('AppointmentRescheduled', v_row, 'athlete');
    return v_row.status;
  end if;
  update scheduling.appointments set move_starts_at = p_starts_at, move_ends_at = v_ends,
    move_location_id = v_slot.location_id, move_location_name = v_slot.location_name,
    move_expires_at = least(now() + interval '24 hours', starts_at, p_starts_at), updated_at = now()
  where id = p_id returning * into v_row;
  v_row.starts_at := v_row.move_starts_at;  -- el aviso lleva la hora que pide
  v_row.ends_at := v_row.move_ends_at;
  perform scheduling.emit('AppointmentMoveRequested', v_row, 'athlete');
  return 'move_requested';
end;
$$;

-- El coach confirma o rechaza el cambio. Si a esa hora ya puso otra cita, no se mueve.
create or replace function scheduling.respond_move(p_id uuid, p_starts_at timestamptz, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
  v_row    scheduling.appointments;
begin
  select * into v_row from scheduling.appointments where id = p_id and tenant_id = v_tenant for update;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  -- p_starts_at: la hora que el coach vio. Si el atleta pidió otra mientras tanto, no se acepta sin verla.
  if p_accept is null or v_row.move_starts_at is null or v_row.move_expires_at <= now() or v_row.move_starts_at is distinct from p_starts_at then
    raise exception 'Este cambio ya no está pendiente' using errcode = '22023';
  end if;
  if not p_accept then
    update scheduling.appointments set move_starts_at = null, move_ends_at = null, move_expires_at = null,
      move_location_id = null, move_location_name = null, updated_at = now()
    where id = p_id returning * into v_row;
    perform scheduling.emit('AppointmentMoveDeclined', v_row, 'coach');
    return;
  end if;
  perform scheduling.expire_requests(v_tenant);
  perform scheduling.check_coach_time(v_tenant, v_row.move_starts_at,
    (extract(epoch from v_row.move_ends_at - v_row.move_starts_at) / 60)::integer,
    case when v_row.move_location_id is null then 'video' else 'in_person' end, v_row.move_location_id, p_id);
  update scheduling.appointments set starts_at = move_starts_at, ends_at = move_ends_at,
    kind = case when move_location_id is null then 'video' else 'in_person' end,
    location_id = move_location_id, location_name = move_location_name, status = 'scheduled', updated_at = now()
  where id = p_id returning * into v_row;
  perform scheduling.emit('AppointmentMoveAccepted', v_row, 'coach');
end;
$$;

-- Reemplaza la de la migración 13: también vence los cambios sin respuesta. La cita sigue a su hora.
create or replace function scheduling.expire_requests(p_tenant uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row scheduling.appointments;
begin
  for v_row in
    update scheduling.appointments set status = 'expired', updated_at = now()
    where status = 'requested' and expires_at <= now() and (p_tenant is null or tenant_id = p_tenant)
    returning *
  loop
    perform scheduling.emit('AppointmentExpired', v_row, 'system');
  end loop;
  for v_row in
    update scheduling.appointments set move_starts_at = null, move_ends_at = null, move_expires_at = null,
      move_location_id = null, move_location_name = null, updated_at = now()
    where move_expires_at <= now() and (p_tenant is null or tenant_id = p_tenant)
    returning *
  loop
    perform scheduling.emit('AppointmentMoveDeclined', v_row, 'system');
  end loop;
end;
$$;

-- Avisos de un cambio pedido: al coach cuando lo piden, al atleta cuando hay respuesta o se vence.
create or replace function notifications.on_appointment_move(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s         notifications.coach_settings;
  a         scheduling.appointments;
  v_person  record;
  v_coach   record;
  v_athlete uuid := (p_payload ->> 'athlete_user_id')::uuid;
  v_at      timestamptz := (p_payload ->> 'starts_at')::timestamptz;
  v_tz      text;
  v_data    jsonb;
begin
  insert into notifications.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  select * into s from notifications.coach_settings where tenant_id = p_tenant_id;
  if not found then
    raise exception 'El coach todavía no existe en notifications';  -- se reintenta
  end if;
  a := scheduling.appointment((p_payload ->> 'appointment_id')::uuid);
  if a.id is null then return; end if;
  select * into v_person from identity.contact(v_athlete);
  select * into v_coach from identity.contact(s.coach_user_id);
  v_data := jsonb_build_object('screen', 'appointment', 'id', a.id);
  if p_event_type = 'AppointmentMoveRequested' then
    v_tz := coaching.tenant_timezone(p_tenant_id);
    perform notifications.notify(s.coach_user_id, 'appointments', p_event_id::text, v_person.full_name || ' quiere mover su cita',
      'Pide ' || notifications.when_text(v_at, v_tz) || '. Mientras no la confirmes, sigue ' || notifications.when_text(a.starts_at, v_tz),
      v_data, s.coach_bookings);
    return;
  end if;
  v_tz := coalesce(v_person.timezone, 'America/Mexico_City');
  perform notifications.notify(v_athlete, 'appointments', p_event_id::text,
    case when p_event_type = 'AppointmentMoveAccepted' then v_coach.first_name || ' confirmó tu cambio'
      when p_payload ->> 'by' = 'system' then v_coach.first_name || ' no contestó tu cambio'
      else v_coach.first_name || ' no puede a esa hora' end,
    case when p_event_type = 'AppointmentMoveAccepted' then 'Tu cita es ' else 'Tu cita sigue ' end
      || notifications.when_text(v_at, v_tz) || ', ' || coalesce(a.location_name, 'videollamada'), v_data, true);
end;
$$;
insert into ops.event_handlers (event_type, consumer, handler_function)
select e, 'notifications', 'on_appointment_move'
from unnest(array['AppointmentMoveRequested', 'AppointmentMoveAccepted', 'AppointmentMoveDeclined']) e
on conflict (event_type, consumer) do update set handler_function = excluded.handler_function;

-- Reemplaza la de la migración 13: además, al terminar se cierra el permiso para reservar.
create or replace function scheduling.on_relationship_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_athlete uuid := (p_payload ->> 'athlete_user_id')::uuid;
begin
  insert into scheduling.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  perform 1 from scheduling.coaches where tenant_id = p_tenant_id for update;
  insert into scheduling.athlete_access as a (tenant_id, athlete_user_id, status, version)
  values (p_tenant_id, v_athlete, p_payload ->> 'status', (p_payload ->> 'version')::integer)
  on conflict (tenant_id, athlete_user_id) do update set
    status = excluded.status, version = excluded.version, updated_at = now(),
    can_book = a.can_book and excluded.status <> 'ended', can_move = a.can_move and excluded.status <> 'ended'
  where a.version < excluded.version;
  if not found then return; end if;  -- evento viejo que llegó tarde
  if p_payload ->> 'status' = 'ended' then
    perform scheduling.cancel_future(p_tenant_id, v_athlete);
    delete from scheduling.athlete_limits where tenant_id = p_tenant_id and athlete_user_id = v_athlete;
  end if;
end;
$$;

revoke all on function scheduling.booking_role(scheduling.appointment_types), scheduling.clear_move(),
  scheduling.expire_requests(uuid), scheduling.set_athlete_booking(uuid[], boolean, boolean),
  scheduling.change_appointment(uuid, timestamptz), scheduling.respond_move(uuid, timestamptz, boolean),
  scheduling.on_relationship_changed(uuid, text, uuid, jsonb), notifications.on_appointment_move(uuid, text, uuid, jsonb)
from public, anon, authenticated, service_role;
grant execute on function scheduling.set_athlete_booking(uuid[], boolean, boolean),
  scheduling.change_appointment(uuid, timestamptz), scheduling.respond_move(uuid, timestamptz, boolean) to authenticated;
