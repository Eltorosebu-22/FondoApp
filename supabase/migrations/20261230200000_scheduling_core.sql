-- =============================================================================
-- Migración 13: scheduling (citas), parte 1
--
-- Idempotente. Escrituras solo por RPC, lecturas con RLS, anon sin acceso.
--
--   * Las horas libres se calculan en cada consulta (`scheduling.slots`) y reservar usa el
--     mismo cálculo: lo que no aparece libre no se puede reservar.
--   * Todo cambio en la agenda de un coach bloquea su fila de `scheduling.coaches`. Así dos
--     personas no apartan la misma hora ni pasan un límite. La restricción de exclusión es
--     la segunda red.
--   * Una solicitud aparta la hora hasta 24 h; vencida, la hora vuelve a estar libre.
--   * "Persona nueva" = no es atleta del coach. Tiene una sola cita por coach.
--
-- Fuera, a propósito: Google Calendar (migración siguiente) y recordatorios (notifications).
-- Reglas: ADR-037, ADR-038, ADR-039 y ADR-054.
-- =============================================================================

create extension if not exists btree_gist with schema extensions;

create schema if not exists scheduling;
revoke all on schema scheduling from public, anon;
grant usage on schema scheduling to authenticated;


-- =============================================================================
-- Tablas
-- =============================================================================

-- Copia de identity y billing. Su fila se bloquea para serializar la agenda.
create table if not exists scheduling.coaches (
  tenant_id     uuid    primary key,
  coach_user_id uuid    not null,
  has_plan      boolean not null default false,
  plan_version  integer not null default 0
);
create index if not exists coaches_user_idx on scheduling.coaches (coach_user_id);

create table if not exists scheduling.athlete_access (
  tenant_id       uuid        not null,
  athlete_user_id uuid        not null,
  status          text        not null check (status in ('active', 'frozen', 'ended')),
  version         integer     not null,
  updated_at      timestamptz not null default now(),
  primary key (tenant_id, athlete_user_id)
);
create index if not exists athlete_access_athlete_idx on scheduling.athlete_access (athlete_user_id);

create table if not exists scheduling.locations (
  id         uuid        primary key,
  tenant_id  uuid        not null references scheduling.coaches (tenant_id) on delete cascade,
  name       text        not null check (char_length(name) between 1 and 80),
  address    text        check (char_length(address) between 1 and 300),
  directions text        check (char_length(directions) between 1 and 500),
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists locations_tenant_idx on scheduling.locations (tenant_id);

-- Hora local del coach, en minutos desde la medianoche. Sin ubicación = videollamada.
create table if not exists scheduling.availability_rules (
  id          uuid     primary key default gen_random_uuid(),
  tenant_id   uuid     not null references scheduling.coaches (tenant_id) on delete cascade,
  weekday     smallint not null check (weekday between 1 and 7),
  start_min   smallint not null check (start_min between 0 and 1410 and start_min % 30 = 0),
  end_min     smallint not null check (end_min <= 1440 and end_min % 30 = 0),
  location_id uuid     references scheduling.locations (id),
  check (end_min > start_min)
);
comment on column scheduling.availability_rules.weekday is '1 = lunes, 7 = domingo.';
create index if not exists availability_rules_tenant_idx on scheduling.availability_rules (tenant_id, weekday);

create table if not exists scheduling.days_off (
  tenant_id uuid not null references scheduling.coaches (tenant_id) on delete cascade,
  day       date not null,
  primary key (tenant_id, day)
);

create table if not exists scheduling.booking_settings (
  tenant_id        uuid     primary key references scheduling.coaches (tenant_id) on delete cascade,
  min_notice_hours smallint not null default 12 check (min_notice_hours between 0 and 168),
  buffer_min       smallint not null default 0 check (buffer_min between 0 and 120),
  max_per_day      smallint check (max_per_day between 1 and 30),
  window_weeks     smallint not null default 4 check (window_weeks between 1 and 12)
);

create table if not exists scheduling.appointment_types (
  id                 uuid        primary key,
  tenant_id          uuid        not null references scheduling.coaches (tenant_id) on delete cascade,
  name               text        not null check (char_length(name) between 1 and 80),
  duration_min       smallint    not null check (duration_min between 15 and 240 and duration_min % 5 = 0),
  kind               text        not null check (kind in ('in_person', 'video')),
  audience           text        not null default 'athletes' check (audience in ('athletes', 'anyone')),
  auto_confirm       boolean     not null default true,
  change_limit_hours smallint    not null default 12 check (change_limit_hours between 0 and 168),
  max_per_athlete    smallint    default 1 check (max_per_athlete between 1 and 30),
  limit_period       text        not null default 'week' check (limit_period in ('day', 'week', 'month', 'once')),
  deleted_at         timestamptz,
  created_at         timestamptz not null default now()
);
comment on column scheduling.appointment_types.max_per_athlete is 'null = sin límite.';
create index if not exists appointment_types_tenant_idx on scheduling.appointment_types (tenant_id);

create table if not exists scheduling.athlete_limits (
  type_id         uuid     not null references scheduling.appointment_types (id) on delete cascade,
  athlete_user_id uuid     not null,
  tenant_id       uuid     not null,
  max_per_athlete smallint not null check (max_per_athlete between 1 and 30),
  primary key (type_id, athlete_user_id)
);
create index if not exists athlete_limits_tenant_idx on scheduling.athlete_limits (tenant_id, athlete_user_id);

create table if not exists scheduling.appointments (
  id              uuid        primary key,
  tenant_id       uuid        not null references scheduling.coaches (tenant_id) on delete cascade,
  athlete_user_id uuid        not null,
  type_id         uuid        references scheduling.appointment_types (id),
  series_id       uuid,
  title           text        not null check (char_length(title) between 1 and 80),
  kind            text        not null check (kind in ('in_person', 'video')),
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  location_id     uuid        references scheduling.locations (id),
  location_name   text,
  booked_by       text        not null check (booked_by in ('coach', 'athlete')),
  as_guest        boolean     not null default false,
  status          text        not null check (status in ('requested', 'scheduled', 'confirmed', 'declined', 'expired', 'cancelled')),
  expires_at      timestamptz,
  cancelled_by    text        check (cancelled_by in ('coach', 'athlete', 'system')),
  late_cancel     boolean     not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (ends_at > starts_at),
  check ((kind = 'in_person') = (location_id is not null)),
  constraint appointments_no_overlap exclude using gist (
    tenant_id with =, tstzrange(starts_at, ends_at) with &&
  ) where (status in ('requested', 'scheduled', 'confirmed'))
);
comment on column scheduling.appointments.as_guest is 'La reservó alguien que no era atleta del coach.';
comment on column scheduling.appointments.late_cancel is 'El atleta canceló fuera de tiempo: cuenta en su límite.';
create index if not exists appointments_tenant_idx on scheduling.appointments (tenant_id, starts_at);
create index if not exists appointments_athlete_idx on scheduling.appointments (athlete_user_id, starts_at);
create index if not exists appointments_expiring_idx on scheduling.appointments (expires_at) where status = 'requested';

-- Ocupado en el calendario externo del coach. Solo horas: nunca títulos ni invitados.
create table if not exists scheduling.busy_blocks (
  tenant_id uuid        not null references scheduling.coaches (tenant_id) on delete cascade,
  starts_at timestamptz not null,
  ends_at   timestamptz not null,
  primary key (tenant_id, starts_at, ends_at),
  check (ends_at > starts_at)
);

create table if not exists scheduling.outbox (
  id           uuid        primary key default gen_random_uuid(),
  event_type   text        not null,
  tenant_id    uuid,
  payload      jsonb       not null default '{}'::jsonb,
  status       text        not null default 'pending'
               check (status in ('pending', 'processing', 'done', 'failed', 'dead')),
  attempts     integer     not null default 0,
  last_error   text,
  created_at   timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists outbox_pending_idx on scheduling.outbox (created_at) where status = 'pending';
create table if not exists scheduling.inbox (
  event_id    uuid        primary key,
  event_type  text        not null,
  received_at timestamptz not null default now()
);


-- =============================================================================
-- RLS
-- =============================================================================

do $$
declare
  v_table text;
begin
  foreach v_table in array array['coaches', 'athlete_access', 'locations', 'availability_rules', 'days_off',
      'booking_settings', 'appointment_types', 'athlete_limits', 'appointments', 'busy_blocks', 'outbox', 'inbox'] loop
    execute format('alter table scheduling.%I enable row level security', v_table);
    execute format('revoke all on scheduling.%I from public, anon, authenticated, service_role', v_table);
  end loop;
  -- Solo el dueño.
  foreach v_table in array array['locations', 'availability_rules', 'days_off', 'booking_settings', 'athlete_limits', 'busy_blocks'] loop
    execute format('grant select on scheduling.%I to authenticated', v_table);
    execute format('drop policy if exists %I on scheduling.%I', v_table || '_select', v_table);
    execute format($p$create policy %I on scheduling.%I for select to authenticated using (
      tenant_id in (select c.tenant_id from scheduling.coaches c where c.coach_user_id = (select auth.uid())))$p$,
      v_table || '_select', v_table);
  end loop;
end;
$$;
grant select on scheduling.coaches, scheduling.athlete_access, scheduling.appointment_types, scheduling.appointments to authenticated;

drop policy if exists coaches_select on scheduling.coaches;
create policy coaches_select on scheduling.coaches for select to authenticated using (coach_user_id = (select auth.uid()));
drop policy if exists athlete_access_select on scheduling.athlete_access;
create policy athlete_access_select on scheduling.athlete_access for select to authenticated using (athlete_user_id = (select auth.uid()));

drop policy if exists appointment_types_select on scheduling.appointment_types;
create policy appointment_types_select on scheduling.appointment_types for select to authenticated using (
  tenant_id in (select c.tenant_id from scheduling.coaches c where c.coach_user_id = (select auth.uid()))
  or (deleted_at is null and (
    tenant_id in (select a.tenant_id from scheduling.athlete_access a
                  where a.athlete_user_id = (select auth.uid()) and a.status = 'active')
    or (audience = 'anyone' and tenant_id in (select coaching.visible_tenants())))));

drop policy if exists appointments_select on scheduling.appointments;
create policy appointments_select on scheduling.appointments for select to authenticated using (
  athlete_user_id = (select auth.uid())
  or tenant_id in (select c.tenant_id from scheduling.coaches c where c.coach_user_id = (select auth.uid())));


-- =============================================================================
-- Contrato de coaching para citas. Sin grants: solo lo llaman funciones del servidor.
-- =============================================================================

create or replace function coaching.tenant_timezone(p_tenant uuid)
returns text language sql stable security definer set search_path = '' as $$
  select timezone from coaching.organizations where id = p_tenant;
$$;
create or replace function coaching.tenant_video_room(p_tenant uuid)
returns text language sql stable security definer set search_path = '' as $$
  select video_room_url from coaching.coach_contacts where tenant_id = p_tenant;
$$;


-- =============================================================================
-- Piezas internas. Sin grants.
-- =============================================================================

-- El coach que llama, con su agenda bloqueada.
create or replace function scheduling.lock_my_agenda(p_needs_plan boolean default true)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_row scheduling.coaches;
begin
  if identity.my_tenant_id() is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_row from scheduling.coaches where tenant_id = identity.my_tenant_id() for update;
  if not found then
    raise exception 'Tu cuenta de coach se está preparando' using errcode = 'P0002';
  end if;
  if p_needs_plan and not v_row.has_plan then
    raise exception 'Tu cuenta no tiene un plan activo' using errcode = 'PT402';
  end if;
  return v_row.tenant_id;
end;
$$;

create or replace function scheduling.emit(p_event text, a scheduling.appointments, p_by text)
returns void language sql security definer set search_path = '' as $$
  insert into scheduling.outbox (event_type, tenant_id, payload)
  select p_event, a.tenant_id, jsonb_build_object('appointment_id', a.id, 'tenant_id', a.tenant_id,
    'coach_user_id', c.coach_user_id, 'athlete_user_id', a.athlete_user_id, 'starts_at', a.starts_at,
    'ends_at', a.ends_at, 'status', a.status, 'late_cancel', a.late_cancel, 'as_guest', a.as_guest, 'by', p_by)
  from scheduling.coaches c where c.tenant_id = a.tenant_id;
$$;

-- Vence solicitudes sin respuesta: de un coach, o de todos.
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
end;
$$;

-- Cómo puede reservar quien llama: 'athlete', 'guest' o null (no puede).
create or replace function scheduling.booking_role(p_type scheduling.appointment_types)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when p_type.id is null or p_type.deleted_at is not null or not identity.is_active_user() or not c.has_plan
      or c.coach_user_id = auth.uid() then null
    when a.status = 'active' then 'athlete'
    when a.status = 'frozen' then null
    when p_type.audience = 'anyone' and p_type.tenant_id in (select coaching.visible_tenants()) then 'guest'
  end
  from scheduling.coaches c
  left join scheduling.athlete_access a on a.tenant_id = c.tenant_id and a.athlete_user_id = auth.uid()
  where c.tenant_id = p_type.tenant_id;
$$;

-- Cuántas le quedan en el periodo de ese día. null = sin límite.
create or replace function scheduling.bookings_left_for(
  p_type scheduling.appointment_types, p_role text, p_athlete uuid, p_day date, p_tz text, p_ignore uuid
)
returns integer language sql stable security definer set search_path = '' as $$
  with lim as (
    select case when p_role = 'guest' then 1
      when p_type.max_per_athlete is null then null
      else coalesce((select l.max_per_athlete from scheduling.athlete_limits l
                     where l.type_id = p_type.id and l.athlete_user_id = p_athlete), p_type.max_per_athlete) end::integer as n
  ), span as (
    select case p_type.limit_period when 'once' then null else date_trunc(p_type.limit_period, p_day::timestamp) end as a
  )
  select greatest(lim.n - (
    select count(*) from scheduling.appointments x, span
    where x.athlete_user_id = p_athlete and x.tenant_id = p_type.tenant_id and x.id is distinct from p_ignore
      and case when p_role = 'guest' then x.as_guest
        else x.type_id = p_type.id and (span.a is null or (x.starts_at >= span.a at time zone p_tz
          and x.starts_at < (span.a + ('1 ' || p_type.limit_period)::interval) at time zone p_tz)) end
      and (x.status in ('scheduled', 'confirmed') or (x.status = 'requested' and x.expires_at > now())
        or (x.status = 'cancelled' and x.late_cancel))), 0)::integer
  from lim where lim.n is not null;
$$;

-- Horas libres de un tipo, entre dos días del coach.
create or replace function scheduling.slots(
  p_type scheduling.appointment_types, p_role text, p_athlete uuid, p_from date, p_to date, p_ignore uuid
)
returns table (starts_at timestamptz, location_id uuid, location_name text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz  text := coaching.tenant_timezone(p_type.tenant_id);
  v_set scheduling.booking_settings;
  v_len interval := make_interval(mins => p_type.duration_min);
begin
  select * into v_set from scheduling.booking_settings s where s.tenant_id = p_type.tenant_id;
  return query
  with days as (
    select d::date as day from generate_series(
      greatest(p_from, (now() at time zone v_tz)::date)::timestamp,
      least(p_to, ((now() + make_interval(weeks => v_set.window_weeks)) at time zone v_tz)::date)::timestamp, interval '1 day') d
    where not exists (select 1 from scheduling.days_off o where o.tenant_id = p_type.tenant_id and o.day = d::date)
      and coalesce(scheduling.bookings_left_for(p_type, p_role, p_athlete, d::date, v_tz, p_ignore), 1) > 0
      and (v_set.max_per_day is null or v_set.max_per_day > (
        select count(*) from scheduling.appointments x
        where x.tenant_id = p_type.tenant_id and x.id is distinct from p_ignore
          and x.starts_at >= d at time zone v_tz and x.starts_at < (d + interval '1 day') at time zone v_tz
          and (x.status in ('scheduled', 'confirmed') or (x.status = 'requested' and x.expires_at > now()))))
  ), candidates as (
    select (days.day + make_interval(mins => m)) at time zone v_tz as t, r.location_id as loc
    from days
    join scheduling.availability_rules r on r.tenant_id = p_type.tenant_id
      and r.weekday = extract(isodow from days.day) and (r.location_id is null) = (p_type.kind = 'video')
    cross join lateral generate_series(r.start_min::integer, r.end_min - p_type.duration_min, 30) m
  )
  select c.t, c.loc, l.name
  from candidates c left join scheduling.locations l on l.id = c.loc
  where c.t >= now() + make_interval(hours => v_set.min_notice_hours) and c.t > now()
    and c.t < now() + make_interval(weeks => v_set.window_weeks)
    and not exists (select 1 from scheduling.appointments x
      where x.tenant_id = p_type.tenant_id and x.id is distinct from p_ignore
        and (x.status in ('scheduled', 'confirmed') or (x.status = 'requested' and x.expires_at > now()))
        and x.starts_at < c.t + v_len + make_interval(mins => v_set.buffer_min)
        and x.ends_at > c.t - make_interval(mins => v_set.buffer_min))
    and not exists (select 1 from scheduling.busy_blocks b
      where b.tenant_id = p_type.tenant_id and b.starts_at < c.t + v_len and b.ends_at > c.t)
  order by c.t;
end;
$$;

-- Elige una hora libre o explica por qué no se puede.
create or replace function scheduling.pick_slot(
  p_type scheduling.appointment_types, p_role text, p_starts_at timestamptz, p_ignore uuid,
  out location_id uuid, out location_name text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz  text := coaching.tenant_timezone(p_type.tenant_id);
  v_day date := (p_starts_at at time zone v_tz)::date;
begin
  if scheduling.bookings_left_for(p_type, p_role, auth.uid(), v_day, v_tz, p_ignore) = 0 then
    raise exception 'Llegaste al límite de citas de este tipo' using errcode = '54000';
  end if;
  if exists (select 1 from scheduling.appointments x where x.athlete_user_id = auth.uid() and x.id is distinct from p_ignore
      and x.starts_at < p_starts_at + make_interval(mins => p_type.duration_min) and x.ends_at > p_starts_at
      and (x.status in ('scheduled', 'confirmed') or (x.status = 'requested' and x.expires_at > now()))) then
    raise exception 'Ya tienes otra cita a esa hora' using errcode = '23505';
  end if;
  select s.location_id, s.location_name into location_id, location_name
  from scheduling.slots(p_type, p_role, auth.uid(), v_day, v_day, p_ignore) s where s.starts_at = p_starts_at;
  if not found then
    raise exception 'Esa hora ya no está libre' using errcode = 'PT409';
  end if;
end;
$$;

-- Que el coach no tenga otra cita ahí, y que el lugar sea suyo. Devuelve el nombre del lugar.
create or replace function scheduling.check_coach_time(
  p_tenant uuid, p_starts_at timestamptz, p_duration integer, p_kind text, p_location uuid, p_ignore uuid
)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_name text;
begin
  if p_starts_at is null or p_starts_at <= now() or p_starts_at > now() + interval '1 year'
     or coalesce(p_duration not between 15 and 240 or p_duration % 5 <> 0, true)
     or p_kind is null or p_kind not in ('in_person', 'video') or (p_kind = 'in_person') <> (p_location is not null) then
    raise exception 'Revisa la hora, la duración y el lugar' using errcode = '22023';
  end if;
  if p_location is not null then
    select name into v_name from scheduling.locations where id = p_location and tenant_id = p_tenant and deleted_at is null;
    if not found then
      raise exception 'La ubicación no existe' using errcode = 'P0002';
    end if;
  end if;
  if exists (select 1 from scheduling.appointments x where x.tenant_id = p_tenant and x.id is distinct from p_ignore
      and x.status in ('requested', 'scheduled', 'confirmed')
      and x.starts_at < p_starts_at + make_interval(mins => p_duration) and x.ends_at > p_starts_at) then
    raise exception 'Ya tienes otra cita el %',
      to_char(p_starts_at at time zone coaching.tenant_timezone(p_tenant), 'DD/MM a las HH24:MI') using errcode = '23505';
  end if;
  return v_name;
end;
$$;


-- =============================================================================
-- RPC del coach: configuración
-- =============================================================================

-- El id lo genera la app, para que un reintento no cree dos.
create or replace function scheduling.save_location(p_id uuid, p_name text, p_address text default null, p_directions text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
begin
  if exists (select 1 from scheduling.locations where id = p_id and (tenant_id <> v_tenant or deleted_at is not null)) then
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  if (select count(*) from scheduling.locations where tenant_id = v_tenant and deleted_at is null and id <> p_id) >= 20 then
    raise exception 'Llegaste al máximo de 20 ubicaciones' using errcode = '54000';
  end if;
  insert into scheduling.locations (id, tenant_id, name, address, directions)
  values (p_id, v_tenant, btrim(p_name), nullif(btrim(p_address), ''), nullif(btrim(p_directions), ''))
  on conflict (id) do update set name = excluded.name, address = excluded.address, directions = excluded.directions;
exception when check_violation or not_null_violation then
  raise exception 'Revisa los datos de la ubicación' using errcode = '22023';
end;
$$;

create or replace function scheduling.delete_location(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
begin
  if exists (select 1 from scheduling.availability_rules where location_id = p_id and tenant_id = v_tenant) then
    raise exception 'Primero quita sus horarios en Disponibilidad' using errcode = '22023';
  end if;
  update scheduling.locations set deleted_at = coalesce(deleted_at, now()) where id = p_id and tenant_id = v_tenant;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
end;
$$;

-- La semana completa: [{weekday, start_min, end_min, location_id}]. No toca citas ya puestas.
create or replace function scheduling.save_availability(p_rules jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
begin
  if jsonb_typeof(p_rules) is distinct from 'array' or jsonb_array_length(p_rules) > 70 then
    raise exception 'Horarios inválidos' using errcode = '22023';
  end if;
  delete from scheduling.availability_rules where tenant_id = v_tenant;
  insert into scheduling.availability_rules (tenant_id, weekday, start_min, end_min, location_id)
  select v_tenant, r.weekday, r.start_min, r.end_min, r.location_id
  from jsonb_to_recordset(p_rules) as r(weekday smallint, start_min smallint, end_min smallint, location_id uuid);
  if exists (select 1 from scheduling.availability_rules r where r.tenant_id = v_tenant and r.location_id is not null
      and not exists (select 1 from scheduling.locations l where l.id = r.location_id and l.tenant_id = v_tenant and l.deleted_at is null)) then
    raise exception 'La ubicación no existe' using errcode = '22023';
  end if;
  if exists (select 1 from scheduling.availability_rules a join scheduling.availability_rules b
      on b.tenant_id = a.tenant_id and b.weekday = a.weekday and b.id > a.id and a.start_min < b.end_min and b.start_min < a.end_min
      where a.tenant_id = v_tenant) then
    raise exception 'Se encima con otro horario de ese día' using errcode = '22023';
  end if;
exception when check_violation or not_null_violation or foreign_key_violation or data_exception then
  if sqlstate = '22023' then raise; end if;
  raise exception 'Horarios inválidos' using errcode = '22023';
end;
$$;

create or replace function scheduling.set_day_off(p_day date, p_off boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
begin
  delete from scheduling.days_off where tenant_id = v_tenant and (day < current_date - 7 or (day = p_day and p_off is not true));
  if p_off is not true then return; end if;
  if p_day is null or p_day not between current_date - 1 and current_date + 731 then
    raise exception 'Fecha inválida' using errcode = '22023';
  end if;
  insert into scheduling.days_off (tenant_id, day) values (v_tenant, p_day) on conflict do nothing;
end;
$$;

-- p_max_per_day null = sin límite.
create or replace function scheduling.save_booking_settings(
  p_min_notice_hours smallint, p_buffer_min smallint, p_max_per_day smallint, p_window_weeks smallint
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
begin
  update scheduling.booking_settings set min_notice_hours = p_min_notice_hours, buffer_min = p_buffer_min,
    max_per_day = p_max_per_day, window_weeks = p_window_weeks where tenant_id = v_tenant;
exception when check_violation or not_null_violation then
  raise exception 'Reglas inválidas' using errcode = '22023';
end;
$$;

create or replace function scheduling.save_appointment_type(
  p_id uuid, p_name text, p_duration_min smallint, p_kind text, p_audience text default 'athletes',
  p_auto_confirm boolean default true, p_change_limit_hours smallint default 12,
  p_max_per_athlete smallint default 1, p_limit_period text default 'week'
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
begin
  if exists (select 1 from scheduling.appointment_types where id = p_id and (tenant_id <> v_tenant or deleted_at is not null)) then
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  if (select count(*) from scheduling.appointment_types where tenant_id = v_tenant and deleted_at is null and id <> p_id) >= 20 then
    raise exception 'Llegaste al máximo de 20 tipos de cita' using errcode = '54000';
  end if;
  insert into scheduling.appointment_types (id, tenant_id, name, duration_min, kind, audience, auto_confirm,
    change_limit_hours, max_per_athlete, limit_period)
  values (p_id, v_tenant, btrim(p_name), p_duration_min, p_kind, p_audience, p_auto_confirm,
    p_change_limit_hours, p_max_per_athlete, p_limit_period)
  on conflict (id) do update set name = excluded.name, duration_min = excluded.duration_min, kind = excluded.kind,
    audience = excluded.audience, auto_confirm = excluded.auto_confirm, change_limit_hours = excluded.change_limit_hours,
    max_per_athlete = excluded.max_per_athlete, limit_period = excluded.limit_period;
  -- Una excepción solo sirve si da más que el límite normal.
  delete from scheduling.athlete_limits where type_id = p_id and (p_max_per_athlete is null or max_per_athlete <= p_max_per_athlete);
exception when check_violation or not_null_violation then
  raise exception 'Revisa los datos del tipo de cita' using errcode = '22023';
end;
$$;

create or replace function scheduling.delete_appointment_type(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
begin
  update scheduling.appointment_types set deleted_at = coalesce(deleted_at, now()) where id = p_id and tenant_id = v_tenant;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
end;
$$;

-- Excepción para un atleta. p_max null = quitarla.
create or replace function scheduling.set_athlete_limit(p_type_id uuid, p_athlete_user_id uuid, p_max smallint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
  v_type   scheduling.appointment_types;
begin
  select * into v_type from scheduling.appointment_types where id = p_type_id and tenant_id = v_tenant and deleted_at is null;
  if not found or not exists (select 1 from scheduling.athlete_access
      where tenant_id = v_tenant and athlete_user_id = p_athlete_user_id and status = 'active') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_max is null then
    delete from scheduling.athlete_limits where type_id = p_type_id and athlete_user_id = p_athlete_user_id;
    return;
  end if;
  if v_type.max_per_athlete is null or p_max not between v_type.max_per_athlete + 1 and 30 then
    raise exception 'La excepción debe dar más que el límite normal' using errcode = '22023';
  end if;
  insert into scheduling.athlete_limits (type_id, athlete_user_id, tenant_id, max_per_athlete)
  values (p_type_id, p_athlete_user_id, v_tenant, p_max)
  on conflict (type_id, athlete_user_id) do update set max_per_athlete = excluded.max_per_athlete;
end;
$$;


-- =============================================================================
-- RPC del coach: citas
-- =============================================================================

-- Agenda con su atleta, hasta 26 semanas seguidas. Puede salirse de sus horarios, no encimarse.
create or replace function scheduling.create_appointment(
  p_id uuid, p_athlete_user_id uuid, p_starts_at timestamptz, p_duration_min integer, p_kind text,
  p_location_id uuid default null, p_type_id uuid default null, p_weeks integer default 1
)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
  v_tz     text := coaching.tenant_timezone(v_tenant);
  v_old    scheduling.appointments;
  v_row    scheduling.appointments;
  v_title  text;
  v_place  text;
  v_start  timestamptz;
begin
  if p_id is null or p_weeks is null or p_weeks not between 1 and 26 then
    raise exception 'Se puede repetir hasta 26 semanas' using errcode = '22023';
  end if;
  select * into v_old from scheduling.appointments where id = p_id;
  if found then
    if v_old.tenant_id = v_tenant and v_old.booked_by = 'coach' and v_old.athlete_user_id = p_athlete_user_id then
      return p_weeks;  -- reintento
    end if;
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  if not exists (select 1 from scheduling.athlete_access
      where tenant_id = v_tenant and athlete_user_id = p_athlete_user_id and status = 'active') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_type_id is not null then
    select name into v_title from scheduling.appointment_types where id = p_type_id and tenant_id = v_tenant and deleted_at is null;
    if not found then
      raise exception 'El tipo de cita no existe' using errcode = 'P0002';
    end if;
  end if;
  perform scheduling.expire_requests(v_tenant);
  for i in 0 .. p_weeks - 1 loop
    -- Misma hora local, aunque cambie el horario de verano.
    v_start := ((p_starts_at at time zone v_tz) + make_interval(weeks => i)) at time zone v_tz;
    v_place := scheduling.check_coach_time(v_tenant, v_start, p_duration_min, p_kind, p_location_id, null);
    insert into scheduling.appointments (id, tenant_id, athlete_user_id, type_id, series_id, title, kind, starts_at, ends_at,
      location_id, location_name, booked_by, status)
    values (case when i = 0 then p_id else gen_random_uuid() end, v_tenant, p_athlete_user_id, p_type_id,
      case when p_weeks > 1 then p_id end, coalesce(v_title, case p_kind when 'video' then 'Videollamada' else 'Entrenamiento' end),
      p_kind, v_start, v_start + make_interval(mins => p_duration_min), p_location_id, v_place, 'coach', 'scheduled')
    returning * into v_row;
    perform scheduling.emit('AppointmentBooked', v_row, 'coach');
  end loop;
  return p_weeks;
end;
$$;

-- Cambiar hora, duración o lugar. El atleta tiene que volver a confirmar.
create or replace function scheduling.move_appointment(
  p_id uuid, p_starts_at timestamptz, p_duration_min integer, p_kind text, p_location_id uuid default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
  v_row    scheduling.appointments;
  v_place  text;
begin
  select * into v_row from scheduling.appointments where id = p_id and tenant_id = v_tenant for update;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_row.status not in ('scheduled', 'confirmed') or v_row.starts_at <= now() then
    raise exception 'Esta cita ya no se puede cambiar' using errcode = '22023';
  end if;
  perform scheduling.expire_requests(v_tenant);
  v_place := scheduling.check_coach_time(v_tenant, p_starts_at, p_duration_min, p_kind, p_location_id, p_id);
  update scheduling.appointments set starts_at = p_starts_at, ends_at = p_starts_at + make_interval(mins => p_duration_min),
    kind = p_kind, location_id = p_location_id, location_name = v_place, status = 'scheduled', updated_at = now()
  where id = p_id returning * into v_row;
  perform scheduling.emit('AppointmentRescheduled', v_row, 'coach');
end;
$$;

create or replace function scheduling.respond_appointment(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := scheduling.lock_my_agenda();
  v_row    scheduling.appointments;
begin
  select * into v_row from scheduling.appointments where id = p_id and tenant_id = v_tenant for update;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_row.status <> 'requested' or v_row.expires_at <= now() or p_accept is null then
    raise exception 'Esta solicitud ya no está pendiente' using errcode = '22023';
  end if;
  update scheduling.appointments set status = case when p_accept then 'scheduled' else 'declined' end,
    expires_at = null, updated_at = now() where id = p_id returning * into v_row;
  perform scheduling.emit(case when p_accept then 'AppointmentAccepted' else 'AppointmentDeclined' end, v_row, 'coach');
end;
$$;


-- =============================================================================
-- RPC del atleta y de la persona nueva
-- =============================================================================

create or replace function scheduling.free_slots(p_type_id uuid, p_from date, p_to date, p_ignore uuid default null)
returns table (starts_at timestamptz, location_id uuid, location_name text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_type scheduling.appointment_types;
  v_role text;
begin
  select * into v_type from scheduling.appointment_types where id = p_type_id;
  v_role := scheduling.booking_role(v_type);
  if v_role is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to - p_from not between 0 and 35 then
    raise exception 'Pide hasta 5 semanas' using errcode = '22023';
  end if;
  -- Solo se ignora una cita propia: si no, revelaría las horas de otros.
  return query select s.* from scheduling.slots(v_type, v_role, auth.uid(), p_from, p_to,
    (select x.id from scheduling.appointments x where x.id = p_ignore and x.athlete_user_id = auth.uid())) s;
end;
$$;

-- Cuántas le quedan en el periodo de ese día. null = sin límite.
create or replace function scheduling.bookings_left(p_type_id uuid, p_day date)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  v_type scheduling.appointment_types;
  v_role text;
begin
  select * into v_type from scheduling.appointment_types where id = p_type_id;
  v_role := scheduling.booking_role(v_type);
  if v_role is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return scheduling.bookings_left_for(v_type, v_role, auth.uid(), p_day, coaching.tenant_timezone(v_type.tenant_id), null);
end;
$$;

-- Devuelve 'scheduled' o 'requested' (falta que el coach la acepte).
create or replace function scheduling.book_appointment(p_id uuid, p_type_id uuid, p_starts_at timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_type scheduling.appointment_types;
  v_row  scheduling.appointments;
  v_role text;
  v_slot record;
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_row from scheduling.appointments where id = p_id;
  if found then
    if v_row.athlete_user_id = auth.uid() and v_row.type_id = p_type_id and v_row.booked_by = 'athlete' then
      return v_row.status;  -- reintento
    end if;
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  if not ops.check_rate_limit('scheduling.book:' || auth.uid()::text, 30, 3600) then
    raise exception 'Demasiados intentos. Intenta más tarde' using errcode = '54000';
  end if;
  -- Primero el candado, después leer: así se ve lo que otra persona acaba de reservar.
  perform 1 from scheduling.coaches c join scheduling.appointment_types t on t.tenant_id = c.tenant_id
  where t.id = p_type_id for update of c;
  select * into v_type from scheduling.appointment_types where id = p_type_id;
  v_role := scheduling.booking_role(v_type);
  if v_role is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform scheduling.expire_requests(v_type.tenant_id);
  select * into v_slot from scheduling.pick_slot(v_type, v_role, p_starts_at, null);
  insert into scheduling.appointments (id, tenant_id, athlete_user_id, type_id, title, kind, starts_at, ends_at,
    location_id, location_name, booked_by, as_guest, status, expires_at)
  values (p_id, v_type.tenant_id, auth.uid(), v_type.id, v_type.name, v_type.kind, p_starts_at,
    p_starts_at + make_interval(mins => v_type.duration_min), v_slot.location_id, v_slot.location_name, 'athlete',
    v_role = 'guest', case when v_type.auto_confirm then 'scheduled' else 'requested' end,
    case when not v_type.auto_confirm then least(now() + interval '24 hours', p_starts_at) end)
  returning * into v_row;
  perform scheduling.emit(case when v_type.auto_confirm then 'AppointmentBooked' else 'AppointmentRequested' end, v_row, 'athlete');
  return v_row.status;
end;
$$;

-- El atleta mueve su cita a otra hora libre, dentro del plazo del coach.
create or replace function scheduling.change_appointment(p_id uuid, p_starts_at timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_type scheduling.appointment_types;
  v_row  scheduling.appointments;
  v_role text;
  v_slot record;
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
  if v_row.starts_at = p_starts_at then return v_row.status; end if;
  if v_row.status not in ('requested', 'scheduled', 'confirmed') or v_row.starts_at <= now()
     or (v_row.status = 'requested' and v_row.expires_at <= now()) then
    raise exception 'Esta cita ya no se puede cambiar' using errcode = '22023';
  end if;
  select * into v_type from scheduling.appointment_types where id = v_row.type_id;
  v_role := scheduling.booking_role(v_type);
  if v_role is null then
    raise exception 'Pídele el cambio a tu coach' using errcode = '22023';
  end if;
  if v_row.status <> 'requested' and v_row.starts_at - make_interval(hours => v_type.change_limit_hours) < now() then
    raise exception 'Ya pasó el plazo para cambiarla. Puedes cancelarla' using errcode = '22023';
  end if;
  perform scheduling.expire_requests(v_row.tenant_id);
  select * into v_slot from scheduling.pick_slot(v_type, v_role, p_starts_at, p_id);
  update scheduling.appointments set starts_at = p_starts_at, ends_at = p_starts_at + make_interval(mins => v_type.duration_min),
    kind = v_type.kind, location_id = v_slot.location_id, location_name = v_slot.location_name,
    status = case when v_type.auto_confirm then 'scheduled' else 'requested' end,
    expires_at = case when not v_type.auto_confirm then least(now() + interval '24 hours', p_starts_at) end, updated_at = now()
  where id = p_id returning * into v_row;
  perform scheduling.emit('AppointmentRescheduled', v_row, 'athlete');
  return v_row.status;
end;
$$;

create or replace function scheduling.confirm_appointment(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row scheduling.appointments;
begin
  select * into v_row from scheduling.appointments where id = p_id and athlete_user_id = auth.uid() for update;
  if not found or not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_row.status = 'confirmed' then return; end if;
  if v_row.status <> 'scheduled' or v_row.starts_at <= now() then
    raise exception 'Esta cita ya no se puede confirmar' using errcode = '22023';
  end if;
  update scheduling.appointments set status = 'confirmed', updated_at = now() where id = p_id returning * into v_row;
  perform scheduling.emit('AppointmentConfirmed', v_row, 'athlete');
end;
$$;


-- =============================================================================
-- RPC de los dos
-- =============================================================================

-- Cancelar siempre se puede antes de que empiece, también sin plan o congelado. Fuera de
-- plazo, al atleta le cuenta en su límite. p_following: el coach cancela también las que siguen.
create or replace function scheduling.cancel_appointment(p_id uuid, p_following boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row  scheduling.appointments;
  v_by   text;
  v_item scheduling.appointments;
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform 1 from scheduling.coaches c join scheduling.appointments a on a.tenant_id = c.tenant_id
  where a.id = p_id and auth.uid() in (a.athlete_user_id, c.coach_user_id) for update of c;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_row from scheduling.appointments where id = p_id;
  v_by := case when v_row.athlete_user_id = auth.uid() then 'athlete' else 'coach' end;
  if v_row.status = 'cancelled' then return; end if;  -- reintento
  if v_row.status not in ('requested', 'scheduled', 'confirmed') or v_row.starts_at <= now() then
    raise exception 'Esta cita ya no se puede cancelar' using errcode = '22023';
  end if;
  for v_item in
    update scheduling.appointments a set status = 'cancelled', cancelled_by = v_by, expires_at = null, updated_at = now(),
      late_cancel = v_by = 'athlete' and a.status <> 'requested' and coalesce(a.starts_at < now() + make_interval(hours =>
        (select t.change_limit_hours from scheduling.appointment_types t where t.id = a.type_id)), false)
    where a.tenant_id = v_row.tenant_id and a.status in ('requested', 'scheduled', 'confirmed')
      and (a.id = p_id or (p_following and v_by = 'coach' and a.series_id = v_row.series_id and a.starts_at > v_row.starts_at))
    returning a.*
  loop
    perform scheduling.emit('AppointmentCancelled', v_item, v_by);
  end loop;
end;
$$;

-- Dirección o enlace: solo el coach y quien tiene una cita aceptada, hasta que termina.
create or replace function scheduling.get_appointment_place(p_id uuid)
returns table (address text, directions text, video_url text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
  select l.address, l.directions, case when a.kind = 'video' then coaching.tenant_video_room(a.tenant_id) end
  from scheduling.appointments a
  join scheduling.coaches c on c.tenant_id = a.tenant_id
  left join scheduling.locations l on l.id = a.location_id
  where a.id = p_id and (c.coach_user_id = auth.uid()
    or (a.athlete_user_id = auth.uid() and a.status in ('scheduled', 'confirmed') and a.ends_at > now()));
end;
$$;


-- =============================================================================
-- Eventos
-- =============================================================================

create or replace function scheduling.on_coach_role_granted(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into scheduling.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  insert into scheduling.coaches (tenant_id, coach_user_id) values (p_tenant_id, (p_payload ->> 'user_id')::uuid);
  insert into scheduling.booking_settings (tenant_id) values (p_tenant_id);
end;
$$;

create or replace function scheduling.on_entitlements_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into scheduling.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  if not exists (select 1 from scheduling.coaches where tenant_id = p_tenant_id) then
    raise exception 'El coach todavía no existe en scheduling';  -- se reintenta
  end if;
  update scheduling.coaches set has_plan = p_payload ->> 'plan_code' <> 'none', plan_version = (p_payload ->> 'version')::integer
  where tenant_id = p_tenant_id and plan_version < (p_payload ->> 'version')::integer;
end;
$$;

-- Cancela las citas futuras de un coach con una persona (o de una cuenta completa).
create or replace function scheduling.cancel_future(p_tenant uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row scheduling.appointments;
begin
  for v_row in
    update scheduling.appointments a set status = 'cancelled', cancelled_by = 'system', expires_at = null, updated_at = now()
    where a.starts_at > now() and a.status in ('requested', 'scheduled', 'confirmed')
      and (p_tenant is null or a.tenant_id = p_tenant)
      and (a.athlete_user_id = p_user or (p_tenant is null and a.tenant_id in (
        select c.tenant_id from scheduling.coaches c where c.coach_user_id = p_user)))
    returning a.*
  loop
    perform scheduling.emit('AppointmentCancelled', v_row, 'system');
  end loop;
end;
$$;

-- Terminar cancela sus citas futuras. Congelar las respeta (ADR-054).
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
    status = excluded.status, version = excluded.version, updated_at = now()
  where a.version < excluded.version;
  if not found then return; end if;  -- evento viejo que llegó tarde
  if p_payload ->> 'status' = 'ended' then
    perform scheduling.cancel_future(p_tenant_id, v_athlete);
    delete from scheduling.athlete_limits where tenant_id = p_tenant_id and athlete_user_id = v_athlete;
  end if;
end;
$$;

create or replace function scheduling.on_user_deactivated(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into scheduling.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  perform scheduling.cancel_future(null, (p_payload ->> 'user_id')::uuid);
end;
$$;

-- IDENTITY: quien reserva sin ser atleta deja ver su nombre y foto a ese coach. Sale en
-- identity.list_my_requesters() con el id de la cita. Cerrada gana siempre.
create or replace function identity.on_guest_appointment(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into identity.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found or not (p_payload ->> 'as_guest')::boolean then return; end if;
  insert into identity.request_access as r (request_id, coach_user_id, athlete_user_id, is_open)
  values ((p_payload ->> 'appointment_id')::uuid, (p_payload ->> 'coach_user_id')::uuid, (p_payload ->> 'athlete_user_id')::uuid,
          p_event_type in ('AppointmentBooked', 'AppointmentRequested'))
  on conflict (request_id) do update set is_open = r.is_open and excluded.is_open;
end;
$$;


-- =============================================================================
-- Grants, auditoría, handlers y tareas
-- =============================================================================

do $$
declare
  v_fn record;
begin
  for v_fn in select p.oid::regprocedure as sig from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname = 'scheduling'
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', v_fn.sig);
  end loop;
end;
$$;
revoke all on function coaching.tenant_timezone(uuid), coaching.tenant_video_room(uuid),
  identity.on_guest_appointment(uuid, text, uuid, jsonb)
from public, anon, authenticated, service_role;
grant execute on function
  scheduling.save_location(uuid, text, text, text), scheduling.delete_location(uuid),
  scheduling.save_availability(jsonb), scheduling.set_day_off(date, boolean),
  scheduling.save_booking_settings(smallint, smallint, smallint, smallint),
  scheduling.save_appointment_type(uuid, text, smallint, text, text, boolean, smallint, smallint, text),
  scheduling.delete_appointment_type(uuid), scheduling.set_athlete_limit(uuid, uuid, smallint),
  scheduling.create_appointment(uuid, uuid, timestamptz, integer, text, uuid, uuid, integer),
  scheduling.move_appointment(uuid, timestamptz, integer, text, uuid), scheduling.respond_appointment(uuid, boolean),
  scheduling.free_slots(uuid, date, date, uuid), scheduling.bookings_left(uuid, date),
  scheduling.book_appointment(uuid, uuid, timestamptz), scheduling.change_appointment(uuid, timestamptz),
  scheduling.confirm_appointment(uuid), scheduling.cancel_appointment(uuid, boolean), scheduling.get_appointment_place(uuid)
to authenticated;

create or replace trigger audit_appointments
  after insert or update on scheduling.appointments
  for each row execute function audit.record_change('id', 'tenant_id', 'status', 'starts_at', 'cancelled_by', 'late_cancel');

insert into ops.event_handlers (event_type, consumer, handler_function) values
  ('CoachRoleGranted',                  'scheduling', 'on_coach_role_granted'),
  ('CoachEntitlementsChanged',          'scheduling', 'on_entitlements_changed'),
  ('AthleteJoinedRoster',               'scheduling', 'on_relationship_changed'),
  ('CoachingRelationshipEnded',         'scheduling', 'on_relationship_changed'),
  ('CoachingRelationshipStatusChanged', 'scheduling', 'on_relationship_changed'),
  ('UserDeactivated',                   'scheduling', 'on_user_deactivated'),
  ('AppointmentRequested',              'identity',   'on_guest_appointment'),
  ('AppointmentBooked',                 'identity',   'on_guest_appointment'),
  ('AppointmentDeclined',               'identity',   'on_guest_appointment'),
  ('AppointmentExpired',                'identity',   'on_guest_appointment'),
  ('AppointmentCancelled',              'identity',   'on_guest_appointment')
on conflict (event_type, consumer) do update set handler_function = excluded.handler_function;

select cron.schedule('expire-appointment-requests', '*/5 * * * *', 'select scheduling.expire_requests()');
