-- =============================================================================
-- Migración 14: notifications
--
-- Idempotente. Escrituras solo por RPC o Sistema, lecturas con RLS, anon sin acceso.
--
--   * `notices` es la lista de avisos dentro de la app. `deliveries` es lo que sale: aviso
--     al teléfono o correo. Un aviso se guarda aunque no salga.
--   * Correo: solo recordatorio de cita (uno por persona al día) y próximos cobros.
--   * `charge_notices` es la prueba de que se avisó del cobro (LFPC, art. 76 Bis). Una vez
--     enviado no se edita ni se borra.
--   * Nada se envía desde aquí: la Edge Function `notifications-worker` toma lo pendiente.
--
-- Reglas: ADR-055.
-- =============================================================================

create schema if not exists notifications;
revoke all on schema notifications from public, anon;
grant usage on schema notifications to authenticated, service_role;


-- =============================================================================
-- Tablas
-- =============================================================================

-- Qué se avisa. Lo decide el coach: lo suyo y lo que reciben sus atletas.
create table if not exists notifications.coach_settings (
  tenant_id            uuid     primary key,
  coach_user_id        uuid     not null unique,
  athlete_day_before   boolean  not null default true,
  athlete_before       boolean  not null default true,
  athlete_before_hours smallint not null default 2 check (athlete_before_hours in (1, 2, 3, 6, 12)),
  athlete_workouts     boolean  not null default true,
  coach_morning        boolean  not null default true,
  coach_before         boolean  not null default true,
  coach_before_hours   smallint not null default 1 check (coach_before_hours in (1, 2, 3, 6, 12)),
  coach_bookings       boolean  not null default true,
  coach_cancellations  boolean  not null default true,
  coach_requests       boolean  not null default true,
  coach_workout_done   boolean  not null default false
);

-- Lo que cada persona silencia. Sin fila = todo encendido.
create table if not exists notifications.preferences (
  user_id         uuid    primary key,
  reminders       boolean not null default true,
  workouts        boolean not null default true,
  email_reminders boolean not null default true
);

create table if not exists notifications.push_tokens (
  token        text        primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$'),
  user_id      uuid        not null,
  platform     text        not null check (platform in ('ios', 'android')),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on notifications.push_tokens (user_id);

create table if not exists notifications.notices (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null,
  category   text        not null check (category in ('athletes', 'workouts', 'appointments')),
  title      text        not null,
  body       text        not null default '',
  data       jsonb       not null default '{}'::jsonb,
  dedupe_key text        not null,
  read_at    timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index if not exists notices_user_idx on notifications.notices (user_id, created_at desc);

create table if not exists notifications.deliveries (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null,
  channel     text        not null check (channel in ('push', 'email')),
  template    text        not null check (template in ('push', 'appointment_reminder', 'charge_notice')),
  payload     jsonb       not null,
  dedupe_key  text        not null,
  status      text        not null default 'pending' check (status in ('pending', 'sending', 'sent', 'skipped', 'dead')),
  attempts    integer     not null default 0,
  next_try_at timestamptz not null default now(),
  expires_at  timestamptz not null,
  last_error  text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  unique (user_id, channel, dedupe_key)
);
create index if not exists deliveries_due_idx on notifications.deliveries (next_try_at) where status in ('pending', 'sending');
create index if not exists deliveries_created_idx on notifications.deliveries (created_at);

-- Expo confirma después si el teléfono sigue registrado.
create table if not exists notifications.push_tickets (
  ticket_id  text        primary key,
  token      text        not null,
  created_at timestamptz not null default now()
);

-- Mismo id que su fila de `deliveries`.
create table if not exists notifications.charge_notices (
  id                     uuid        primary key,
  tenant_id              uuid        not null,
  user_id                uuid        not null,
  stripe_subscription_id text        not null,
  kind                   text        not null check (kind in ('trial_end', 'renewal')),
  plan_name              text        not null,
  bill_interval          text        not null check (bill_interval in ('month', 'year')),
  amount_cents           integer     not null check (amount_cents >= 0),
  charge_at              timestamptz not null,
  created_at             timestamptz not null default now(),
  email_to               text,
  subject                text,
  body                   text,
  provider_id            text        unique,
  sent_at                timestamptz,
  delivered_at           timestamptz,
  bounced_at             timestamptz
);
comment on table notifications.charge_notices is 'Prueba de cada aviso de cobro. No se borra (ADR-055).';
create index if not exists charge_notices_tenant_idx on notifications.charge_notices (tenant_id, charge_at desc);

create or replace function notifications.protect_charge_notice()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Enviado: solo se puede anotar una vez si llegó o rebotó.
  if tg_op = 'DELETE' or (old.sent_at is not null and
      (to_jsonb(new) - 'delivered_at' - 'bounced_at' <> to_jsonb(old) - 'delivered_at' - 'bounced_at'
       or (old.delivered_at is not null and new.delivered_at is distinct from old.delivered_at)
       or (old.bounced_at is not null and new.bounced_at is distinct from old.bounced_at))) then
    raise exception 'El registro de avisos de cobro no se edita ni se borra' using errcode = '42501';
  end if;
  return new;
end;
$$;
create or replace trigger charge_notices_immutable before update or delete on notifications.charge_notices
  for each row execute function notifications.protect_charge_notice();

create table if not exists notifications.inbox (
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
  foreach v_table in array array['coach_settings', 'preferences', 'push_tokens', 'notices', 'deliveries',
      'push_tickets', 'charge_notices', 'inbox'] loop
    execute format('alter table notifications.%I enable row level security', v_table);
    execute format('revoke all on notifications.%I from public, anon, authenticated, service_role', v_table);
  end loop;
end;
$$;
grant select on notifications.coach_settings, notifications.preferences, notifications.notices, notifications.charge_notices to authenticated;

drop policy if exists coach_settings_select on notifications.coach_settings;
create policy coach_settings_select on notifications.coach_settings for select to authenticated using (coach_user_id = (select auth.uid()));
drop policy if exists preferences_select on notifications.preferences;
create policy preferences_select on notifications.preferences for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists notices_select on notifications.notices;
-- El admin lee los de todos, menos los de citas: las citas son privadas (ADR-054).
create policy notices_select on notifications.notices for select to authenticated
  using (user_id = (select auth.uid()) or (category <> 'appointments' and (select identity.is_admin())));
drop policy if exists charge_notices_select on notifications.charge_notices;
create policy charge_notices_select on notifications.charge_notices for select to authenticated
  using (user_id = (select auth.uid()) or (select identity.is_admin()));


-- =============================================================================
-- Contratos de otros módulos. Sin grants: solo los llaman funciones del servidor.
-- =============================================================================

create or replace function identity.contact(p_user uuid, out first_name text, out full_name text, out timezone text, out is_active boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(split_part(btrim(p.full_name), ' ', 1), ''), 'Alguien'), coalesce(nullif(btrim(p.full_name), ''), 'Alguien'),
    p.timezone, p.status = 'active'
  from identity.profiles p where p.user_id = p_user;
$$;
create or replace function identity.contact_email(p_user uuid, p_only_confirmed boolean)
returns text language sql stable security definer set search_path = '' as $$
  select u.email from auth.users u where u.id = p_user and (not p_only_confirmed or u.email_confirmed_at is not null);
$$;
create or replace function delivery.log_title(p_log_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select title from delivery.workout_logs where id = p_log_id and shared;
$$;
create or replace function scheduling.appointment(p_id uuid)
returns scheduling.appointments language sql stable security definer set search_path = '' as $$
  select * from scheduling.appointments where id = p_id;
$$;
create or replace function scheduling.upcoming(p_until timestamptz)
returns setof scheduling.appointments language sql stable security definer set search_path = '' as $$
  select * from scheduling.appointments
  where status in ('scheduled', 'confirmed') and starts_at > now() and starts_at <= p_until;
$$;
create index if not exists appointments_upcoming_idx on scheduling.appointments (starts_at) where status in ('scheduled', 'confirmed');

-- Cobros que vienen. El monto es el que el coach aceptó para ese plan; el descuento solo
-- aplica al primer cobro, al terminar la prueba.
create or replace function billing.upcoming_charges(p_until timestamptz)
returns table (tenant_id uuid, user_id uuid, stripe_subscription_id text, kind text, plan_name text,
  bill_interval text, amount_cents integer, charge_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.tenant_id, c.coach_user_id, s.stripe_subscription_id,
    case s.status when 'trialing' then 'trial_end' else 'renewal' end, p.name, x.period,
    coalesce(k.amount_cents - case when s.status = 'trialing' then k.discount_cents else 0 end,
      case x.period when 'year' then p.price_year_cents else p.price_month_cents end),
    x.charge_at
  from billing.subscriptions s
  join billing.coaches c on c.tenant_id = s.tenant_id
  cross join lateral (select coalesce(s.next_plan_code, s.plan_code) as plan, coalesce(s.next_bill_interval, s.bill_interval) as period,
    case s.status when 'trialing' then s.trial_ends_at else s.current_period_end end as charge_at) x
  join billing.plans p on p.code = x.plan
  left join lateral (select n.amount_cents, n.discount_cents from billing.consents n
    where n.tenant_id = s.tenant_id and n.plan_code = x.plan and n.bill_interval = x.period
    order by n.accepted_at desc limit 1) k on true
  where s.status in ('trialing', 'active') and not s.cancel_at_period_end and s.cancel_requested_at is null
    and s.rejected_reason is null and s.disputed_at is null
    and x.charge_at > now() and x.charge_at <= p_until;
$$;


-- =============================================================================
-- Piezas internas. Sin grants.
-- =============================================================================

-- 'vie 25 dic, 10:00'
create or replace function notifications.when_text(p_at timestamptz, p_tz text)
returns text language sql stable set search_path = '' as $$
  select (array['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'])[extract(isodow from t)::integer] || ' ' || extract(day from t)::integer || ' '
    || (array['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'])[extract(month from t)::integer]
    || ', ' || to_char(t, 'FMHH24:MI')
  from (select p_at at time zone p_tz as t) x;
$$;

-- Guarda el aviso y, si toca, lo manda al teléfono. Repetirlo no hace nada.
create or replace function notifications.notify(
  p_user uuid, p_category text, p_key text, p_title text, p_body text, p_data jsonb,
  p_push boolean, p_expires_at timestamptz default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce((identity.contact(p_user)).is_active, false) then return; end if;
  insert into notifications.notices (user_id, category, title, body, data, dedupe_key)
  values (p_user, p_category, left(p_title, 120), left(p_body, 300), p_data, p_key) on conflict do nothing;
  if not found or not p_push or not exists (select 1 from notifications.push_tokens where user_id = p_user) then return; end if;
  -- Tope por persona: nadie puede hacer sonar un teléfono sin fin.
  if (select count(*) from notifications.deliveries
      where user_id = p_user and channel = 'push' and created_at > now() - interval '1 day') >= 50 then return; end if;
  insert into notifications.deliveries (user_id, channel, template, payload, dedupe_key, expires_at)
  values (p_user, 'push', 'push', jsonb_build_object('title', left(p_title, 120), 'body', left(p_body, 300), 'data', p_data),
    p_key, coalesce(p_expires_at, now() + interval '12 hours'))
  on conflict do nothing;
end;
$$;

-- Un solo correo por persona al día, con todas sus citas de ese día. Máximo 80 al día en
-- toda la plataforma: así los avisos de cobro siempre tienen lugar.
create or replace function notifications.queue_reminder_email(p_user uuid, p_first scheduling.appointments, p_tz text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (p_first.starts_at at time zone p_tz)::date;
begin
  if identity.contact_email(p_user, true) is null then return; end if;
  if (select count(*) from notifications.deliveries where template = 'appointment_reminder'
      and created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') >= 80 then return; end if;
  insert into notifications.deliveries (user_id, channel, template, payload, dedupe_key, expires_at)
  select p_user, 'email', 'appointment_reminder', jsonb_build_object(
      'name', (identity.contact(p_user)).first_name,
      'items', jsonb_agg(jsonb_build_object('when', notifications.when_text(a.starts_at, p_tz), 'title', a.title,
        'coach', (identity.contact(s.coach_user_id)).full_name, 'place', coalesce(a.location_name, 'Videollamada')) order by a.starts_at)),
    'day:' || v_day, p_first.starts_at
  from scheduling.upcoming(now() + interval '48 hours') a
  join notifications.coach_settings s on s.tenant_id = a.tenant_id
  where a.athlete_user_id = p_user and (a.starts_at at time zone p_tz)::date = v_day
  having count(*) > 0
  on conflict do nothing;
end;
$$;


-- =============================================================================
-- Eventos de los demás módulos
-- =============================================================================

create or replace function notifications.on_coach_role_granted(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into notifications.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  insert into notifications.coach_settings (tenant_id, coach_user_id) values (p_tenant_id, (p_payload ->> 'user_id')::uuid)
  on conflict do nothing;
end;
$$;

-- Coaches que ya existían.
insert into notifications.coach_settings (tenant_id, coach_user_id) select tenant_id, coach_user_id from roster.coaches
on conflict do nothing;

create or replace function notifications.on_user_deactivated(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into notifications.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  delete from notifications.push_tokens where user_id = (p_payload ->> 'user_id')::uuid;
end;
$$;

create or replace function notifications.on_event(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s         notifications.coach_settings;
  a         scheduling.appointments;
  v_person  record;
  v_coach   record;
  v_athlete uuid := (p_payload ->> 'athlete_user_id')::uuid;
  v_by      text := p_payload ->> 'by';
  v_group   text;
  v_when    text;
  v_place   text;
  v_data    jsonb;
begin
  insert into notifications.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  select * into s from notifications.coach_settings where tenant_id = p_tenant_id;
  if not found then
    raise exception 'El coach todavía no existe en notifications';  -- se reintenta
  end if;
  select * into v_person from identity.contact(v_athlete);
  select * into v_coach from identity.contact(s.coach_user_id);

  if p_event_type = 'CoachingRequestSent' then
    perform notifications.notify(s.coach_user_id, 'athletes', p_event_id::text, v_person.full_name || ' quiere entrenar contigo', '',
      jsonb_build_object('screen', 'requests'), s.coach_requests);
  elsif p_event_type = 'AthleteJoinedRoster' then
    perform notifications.notify(s.coach_user_id, 'athletes', p_event_id::text, v_person.full_name || ' ya es tu atleta', '',
      jsonb_build_object('screen', 'athlete', 'id', v_athlete), false);
  elsif p_event_type = 'CoachingRequestAccepted' then
    perform notifications.notify(v_athlete, 'athletes', p_event_id::text, v_coach.first_name || ' ya es tu coach', 'Pronto verás aquí tus rutinas.',
      jsonb_build_object('screen', 'coaches'), true);
  elsif p_event_type = 'CoachingRequestDeclined' then
    perform notifications.notify(v_athlete, 'athletes', p_event_id::text, v_coach.first_name || ' no puede tomar tu solicitud por ahora', '',
      jsonb_build_object('screen', 'explore'), false);
  elsif p_event_type = 'WorkoutCompleted' then
    perform notifications.notify(s.coach_user_id, 'workouts', p_event_id::text,
      v_person.full_name || ' terminó ' || coalesce(delivery.log_title((p_payload ->> 'log_id')::uuid), 'su rutina'), '',
      jsonb_build_object('screen', 'result', 'id', p_payload ->> 'log_id'), s.coach_workout_done);
  elsif p_event_type = 'WorkoutAssigned' then
    -- Asignar varias semanas de una vez es un solo aviso.
    perform notifications.notify(v_athlete, 'workouts',
      'assigned:' || p_tenant_id || ':' || floor(extract(epoch from now()) / 600), v_coach.first_name || ' te puso rutinas nuevas', 'Ábrelas para ver qué días te tocan.',
      jsonb_build_object('screen', 'workouts'),
      s.athlete_workouts and coalesce((select workouts from notifications.preferences where user_id = v_athlete), true));
  else
    a := scheduling.appointment((p_payload ->> 'appointment_id')::uuid);
    if a.id is null then return; end if;
    -- Una serie de citas es un solo aviso; terminar la relación, también.
    v_group := p_event_type || ':' || case when v_by = 'system' and p_event_type = 'AppointmentCancelled' then p_tenant_id::text || ':' || floor(extract(epoch from now()) / 600)
      when v_by = 'coach' and a.series_id is not null and p_event_type in ('AppointmentBooked', 'AppointmentCancelled') then a.series_id::text || ':' || floor(extract(epoch from now()) / 600)
      else p_event_id::text end;
    v_data := jsonb_build_object('screen', 'appointment', 'id', a.id);
    v_place := coalesce(a.location_name, 'videollamada');
    if v_by = 'athlete' then
      v_when := notifications.when_text((p_payload ->> 'starts_at')::timestamptz, coaching.tenant_timezone(p_tenant_id)) || ', ' || v_place;
      if p_event_type = 'AppointmentCancelled' then
        perform notifications.notify(s.coach_user_id, 'appointments', v_group, v_person.full_name || ' canceló su cita', v_when, v_data, s.coach_cancellations);
      elsif p_event_type in ('AppointmentBooked', 'AppointmentRequested', 'AppointmentRescheduled') then
        perform notifications.notify(s.coach_user_id, 'appointments', v_group, v_person.full_name || case p_event_type
          when 'AppointmentBooked' then ' reservó una cita' when 'AppointmentRequested' then ' pide una cita' else ' cambió su cita' end,
          v_when, v_data, s.coach_bookings);
      end if;
    else
      -- Lo que cambia la cita del atleta le llega siempre: no se puede silenciar.
      v_when := notifications.when_text((p_payload ->> 'starts_at')::timestamptz, coalesce(v_person.timezone, 'America/Mexico_City')) || ', ' || v_place;
      perform notifications.notify(v_athlete, 'appointments', v_group, case p_event_type
          when 'AppointmentBooked' then v_coach.first_name || ' te agendó una cita'
          when 'AppointmentAccepted' then v_coach.first_name || ' aceptó tu cita'
          when 'AppointmentDeclined' then v_coach.first_name || ' no puede a esa hora'
          when 'AppointmentRescheduled' then v_coach.first_name || ' cambió tu cita'
          when 'AppointmentExpired' then 'Tu solicitud de cita venció'
          else 'Se canceló tu cita con ' || v_coach.first_name end, v_when, v_data, true);
    end if;
  end if;
end;
$$;


-- =============================================================================
-- Tareas: recordatorios, cobros y limpieza
-- =============================================================================

create or replace function notifications.queue_reminders()
returns void language plpgsql security definer set search_path = '' as $$
declare
  a        scheduling.appointments;
  s        notifications.coach_settings;
  v_person record;
  v_coach  record;
  v_tz     text;
  v_place  text;
  v_wants  boolean;
  v_count  integer;
  v_first  timestamptz;
begin
  for a in select * from scheduling.upcoming(now() + interval '24 hours') u order by u.starts_at loop
    select * into s from notifications.coach_settings where tenant_id = a.tenant_id;
    continue when not found;
    select * into v_person from identity.contact(a.athlete_user_id);
    select * into v_coach from identity.contact(s.coach_user_id);
    v_tz := coaching.tenant_timezone(a.tenant_id);
    v_place := coalesce(a.location_name, 'Videollamada');
    v_wants := coalesce((select reminders from notifications.preferences where user_id = a.athlete_user_id), true);

    -- Un día antes. No si se agendó con menos de un día: acaba de enterarse.
    if s.athlete_day_before and a.starts_at > now() + interval '12 hours' and a.created_at <= a.starts_at - interval '24 hours' then
      if v_wants then
        perform notifications.notify(a.athlete_user_id, 'appointments', 'day:' || a.id || ':' || a.starts_at, 'Tu cita con ' || v_coach.first_name || ' es mañana',
          notifications.when_text(a.starts_at, v_person.timezone) || ', ' || v_place || case a.status when 'scheduled' then '. ¿Vas?' else '' end,
          jsonb_build_object('screen', 'appointment', 'id', a.id), true, a.starts_at);
      end if;
      if coalesce((select email_reminders from notifications.preferences where user_id = a.athlete_user_id), true) and v_person.is_active then
        perform notifications.queue_reminder_email(a.athlete_user_id, a, v_person.timezone);
      end if;
    end if;
    if s.athlete_before and v_wants and a.starts_at <= now() + make_interval(hours => s.athlete_before_hours)
       and a.created_at <= a.starts_at - make_interval(hours => s.athlete_before_hours) then
      perform notifications.notify(a.athlete_user_id, 'appointments', 'soon:' || a.id || ':' || a.starts_at, 'Hoy tienes cita con ' || v_coach.first_name,
        notifications.when_text(a.starts_at, v_person.timezone) || ', ' || v_place, jsonb_build_object('screen', 'appointment', 'id', a.id), true, a.starts_at);
    end if;
    if s.coach_before and a.starts_at <= now() + make_interval(hours => s.coach_before_hours)
       and a.created_at <= a.starts_at - make_interval(hours => s.coach_before_hours) then
      perform notifications.notify(s.coach_user_id, 'appointments', 'soon:' || a.id || ':' || a.starts_at, 'Tu cita con ' || v_person.first_name || ' ya casi empieza',
        notifications.when_text(a.starts_at, v_tz) || ', ' || v_place || case a.status when 'confirmed' then '. Ya confirmó.' else '. Sin confirmar.' end,
        jsonb_build_object('screen', 'appointment', 'id', a.id), true, a.starts_at);
    end if;
  end loop;

  -- Resumen de las 7 de la mañana del coach.
  for s in select c.* from notifications.coach_settings c
    where c.coach_morning and extract(hour from now() at time zone coaching.tenant_timezone(c.tenant_id)) = 7
  loop
    v_tz := coaching.tenant_timezone(s.tenant_id);
    select count(*), min(u.starts_at) into v_count, v_first from scheduling.upcoming(now() + interval '24 hours') u
    where u.tenant_id = s.tenant_id and (u.starts_at at time zone v_tz)::date = (now() at time zone v_tz)::date;
    if v_count > 0 then
      perform notifications.notify(s.coach_user_id, 'appointments', 'morning:' || (now() at time zone v_tz)::date,
        'Hoy tienes ' || v_count || case v_count when 1 then ' cita' else ' citas' end, 'La primera es a las ' || to_char(v_first at time zone v_tz, 'FMHH24:MI') || '.',
        jsonb_build_object('screen', 'appointments'), true, now() + interval '3 hours');
    end if;
  end loop;
end;
$$;

-- 7 días antes de cada cobro. Si cambia el plan o el monto, sale otro aviso con el dato bueno.
create or replace function notifications.queue_charge_notices()
returns void language plpgsql security definer set search_path = '' as $$
declare
  c     record;
  v_id  uuid;
begin
  for c in select * from billing.upcoming_charges(now() + interval '7 days') loop
    insert into notifications.deliveries (user_id, channel, template, payload, dedupe_key, expires_at)
    values (c.user_id, 'email', 'charge_notice', jsonb_build_object('name', (identity.contact(c.user_id)).first_name, 'kind', c.kind,
        'plan', c.plan_name, 'interval', c.bill_interval, 'amount_cents', c.amount_cents, 'charge_at', c.charge_at,
        'date', notifications.when_text(c.charge_at, coaching.tenant_timezone(c.tenant_id))),
      concat_ws(':', 'charge', c.stripe_subscription_id, (c.charge_at at time zone 'UTC')::date, c.plan_name, c.bill_interval, c.amount_cents), c.charge_at)
    on conflict do nothing returning id into v_id;
    if v_id is not null then
      insert into notifications.charge_notices (id, tenant_id, user_id, stripe_subscription_id, kind, plan_name, bill_interval, amount_cents, charge_at)
      values (v_id, c.tenant_id, c.user_id, c.stripe_subscription_id, c.kind, c.plan_name, c.bill_interval, c.amount_cents, c.charge_at);
    end if;
  end loop;
end;
$$;

create or replace function notifications.purge_old()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from notifications.notices where created_at < now() - interval '90 days';
  -- Los de cobro se quedan: su clave evita repetir el aviso.
  delete from notifications.deliveries where created_at < now() - interval '90 days' and template <> 'charge_notice';
  delete from notifications.push_tickets where created_at < now() - interval '2 days';
  delete from notifications.push_tokens where last_seen_at < now() - interval '180 days';
end;
$$;

create or replace function notifications.wake_worker()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url    text;
  v_secret text;
begin
  if not exists (select 1 from notifications.deliveries where status in ('pending', 'sending') and next_try_at <= now())
     and not exists (select 1 from notifications.push_tickets where created_at < now() - interval '15 minutes') then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'notifications_worker_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'notifications_worker_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-worker-secret', v_secret), timeout_milliseconds := 20000);
end;
$$;


-- =============================================================================
-- RPC de la Edge Function (service_role)
-- =============================================================================

-- Toma lo pendiente, primero los cobros. Si la función muere a la mitad, se retoma en 5 minutos.
create or replace function notifications.claim_deliveries(p_limit integer default 50)
returns table (id uuid, template text, payload jsonb, email text, tokens text[], expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  update notifications.deliveries d set status = 'skipped', last_error = 'Venció antes de enviarse'
  where d.status in ('pending', 'sending') and d.expires_at <= now();
  return query
  with taken as (
    update notifications.deliveries d set status = 'sending', attempts = d.attempts + 1, next_try_at = now() + interval '5 minutes'
    where d.id in (select x.id from notifications.deliveries x where x.status in ('pending', 'sending') and x.next_try_at <= now()
                   order by (x.template = 'charge_notice') desc, x.created_at limit least(p_limit, 100) for update skip locked)
    returning d.*
  )
  select t.id, t.template, t.payload,
    case when t.channel = 'email' then identity.contact_email(t.user_id, t.template <> 'charge_notice') end,
    case when t.channel = 'push' then array(select k.token from notifications.push_tokens k where k.user_id = t.user_id) end,
    t.expires_at
  from taken t;
end;
$$;

-- p_sent (correos de cobro): {email_to, subject, body, provider_id}: lo que de verdad se envió.
create or replace function notifications.finish_delivery(p_id uuid, p_error text default null, p_sent jsonb default null, p_tickets jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row notifications.deliveries;
begin
  -- Un cobro se intenta muchas más veces: avisar es obligatorio.
  update notifications.deliveries d set
    status = case when p_error is null then 'sent' when d.attempts >= case d.template when 'charge_notice' then 40 else 5 end then 'dead' else 'pending' end,
    next_try_at = now() + least(d.attempts * d.attempts, 180) * interval '1 minute',
    last_error = left(p_error, 500), sent_at = case when p_error is null then now() end
  where d.id = p_id and d.status = 'sending' returning * into v_row;
  if not found or p_error is not null then return; end if;
  if v_row.template = 'charge_notice' then
    update notifications.charge_notices set sent_at = now(), email_to = p_sent ->> 'email_to', subject = p_sent ->> 'subject',
      body = p_sent ->> 'body', provider_id = p_sent ->> 'provider_id' where id = p_id;
  end if;
  insert into notifications.push_tickets (ticket_id, token)
  select t ->> 'id', t ->> 'token' from jsonb_array_elements(coalesce(p_tickets, '[]')) t on conflict do nothing;
end;
$$;

create or replace function notifications.tickets_to_check(p_limit integer default 300)
returns setof text language sql stable security definer set search_path = '' as $$
  select ticket_id from notifications.push_tickets where created_at < now() - interval '15 minutes' order by created_at limit least(p_limit, 300);
$$;

-- Teléfonos que ya no existen: por ticket revisado o por token rechazado al enviar.
create or replace function notifications.finish_tickets(p_checked text[], p_dead_tickets text[] default '{}', p_dead_tokens text[] default '{}')
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from notifications.push_tokens where token = any (p_dead_tokens)
    or token in (select t.token from notifications.push_tickets t where t.ticket_id = any (p_dead_tickets));
  delete from notifications.push_tickets where ticket_id = any (p_checked);
end;
$$;

-- Aviso de Resend: el correo de cobro llegó o rebotó. Se busca por nuestro id, que viaja en el
-- correo: el aviso puede llegar antes de que se guarde el id de Resend.
create or replace function notifications.record_email_result(p_id uuid, p_result text, p_at timestamptz)
returns void language sql security definer set search_path = '' as $$
  update notifications.charge_notices set
    delivered_at = case when p_result = 'delivered' then coalesce(delivered_at, p_at) else delivered_at end,
    bounced_at = case when p_result = 'bounced' then coalesce(bounced_at, p_at) else bounced_at end
  where id = p_id;
$$;


-- =============================================================================
-- RPC de la persona
-- =============================================================================

create or replace function notifications.register_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not ops.check_rate_limit('push_token:' || auth.uid()::text, 60, 3600) then
    raise exception 'Demasiados intentos. Intenta más tarde' using errcode = '54000';
  end if;
  -- Un teléfono es de quien tiene la sesión abierta.
  insert into notifications.push_tokens as t (token, user_id, platform) values (p_token, auth.uid(), p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
  delete from notifications.push_tokens where user_id = auth.uid() and token not in (
    select k.token from notifications.push_tokens k where k.user_id = auth.uid() order by k.last_seen_at desc, k.token limit 5);
exception when check_violation or not_null_violation then
  raise exception 'Teléfono inválido' using errcode = '22023';
end;
$$;

create or replace function notifications.remove_push_token(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from notifications.push_tokens where token = p_token and user_id = auth.uid();
$$;

-- p_ids null = todos.
create or replace function notifications.mark_notices_read(p_ids uuid[] default null)
returns void language sql security definer set search_path = '' as $$
  update notifications.notices set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
$$;

create or replace function notifications.save_preferences(p_reminders boolean, p_workouts boolean, p_email_reminders boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  insert into notifications.preferences as p (user_id, reminders, workouts, email_reminders)
  values (auth.uid(), p_reminders, p_workouts, p_email_reminders)
  on conflict (user_id) do update set reminders = excluded.reminders, workouts = excluded.workouts, email_reminders = excluded.email_reminders;
exception when not_null_violation then
  raise exception 'Valor inválido' using errcode = '22023';
end;
$$;

-- Solo cambia lo que viene en p_changes. Cualquier otro campo es un error.
create or replace function notifications.save_coach_settings(p_changes jsonb)
returns notifications.coach_settings language plpgsql security definer set search_path = '' as $$
declare
  v_row notifications.coach_settings;
begin
  if identity.my_tenant_id() is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_row from notifications.coach_settings where tenant_id = identity.my_tenant_id() for update;
  if not found then
    raise exception 'Tu cuenta de coach se está preparando' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_changes) is distinct from 'object' or p_changes ?| array['tenant_id', 'coach_user_id']
     or exists (select 1 from jsonb_object_keys(p_changes) k where not to_jsonb(v_row) ? k) then
    raise exception 'Ajuste inválido' using errcode = '22023';
  end if;
  begin
    v_row := jsonb_populate_record(v_row, p_changes);
    update notifications.coach_settings set athlete_day_before = v_row.athlete_day_before, athlete_before = v_row.athlete_before,
      athlete_before_hours = v_row.athlete_before_hours, athlete_workouts = v_row.athlete_workouts, coach_morning = v_row.coach_morning,
      coach_before = v_row.coach_before, coach_before_hours = v_row.coach_before_hours, coach_bookings = v_row.coach_bookings,
      coach_cancellations = v_row.coach_cancellations, coach_requests = v_row.coach_requests, coach_workout_done = v_row.coach_workout_done
    where tenant_id = v_row.tenant_id;
  exception when check_violation or not_null_violation or data_exception then
    raise exception 'Ajuste inválido' using errcode = '22023';
  end;
  return v_row;
end;
$$;


-- =============================================================================
-- Grants, handlers y tareas
-- =============================================================================

do $$
declare
  v_fn record;
begin
  for v_fn in select p.oid::regprocedure as sig from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname = 'notifications'
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', v_fn.sig);
  end loop;
end;
$$;
revoke all on function identity.contact(uuid), identity.contact_email(uuid, boolean), delivery.log_title(uuid),
  scheduling.appointment(uuid), scheduling.upcoming(timestamptz), billing.upcoming_charges(timestamptz)
from public, anon, authenticated, service_role;
grant execute on function
  notifications.register_push_token(text, text), notifications.remove_push_token(text), notifications.mark_notices_read(uuid[]),
  notifications.save_preferences(boolean, boolean, boolean), notifications.save_coach_settings(jsonb)
to authenticated;
grant execute on function
  notifications.claim_deliveries(integer), notifications.finish_delivery(uuid, text, jsonb, jsonb),
  notifications.tickets_to_check(integer), notifications.finish_tickets(text[], text[], text[]),
  notifications.record_email_result(uuid, text, timestamptz)
to service_role;

-- Lo que pasó antes de existir este módulo no se avisa: se cierran los eventos que nadie esperaba.
do $$
declare
  v_schema text;
begin
  if exists (select 1 from ops.event_handlers where consumer = 'notifications') then return; end if;
  foreach v_schema in array array['roster', 'delivery', 'scheduling'] loop
    execute format('update %I.outbox o set status = ''done'', processed_at = now() where o.status = ''pending''
      and not exists (select 1 from ops.event_handlers h where h.event_type = o.event_type)', v_schema);
  end loop;
end;
$$;

insert into ops.event_handlers (event_type, consumer, handler_function)
select e, 'notifications', 'on_event' from unnest(array['CoachingRequestSent', 'CoachingRequestAccepted', 'CoachingRequestDeclined',
  'AthleteJoinedRoster', 'WorkoutAssigned', 'WorkoutCompleted', 'AppointmentBooked', 'AppointmentRequested', 'AppointmentAccepted',
  'AppointmentDeclined', 'AppointmentExpired', 'AppointmentRescheduled', 'AppointmentCancelled']) e
union all values ('CoachRoleGranted', 'notifications', 'on_coach_role_granted'), ('UserDeactivated', 'notifications', 'on_user_deactivated')
on conflict (event_type, consumer) do update set handler_function = excluded.handler_function;

select cron.schedule('queue-appointment-reminders', '*/5 * * * *', 'select notifications.queue_reminders()');
select cron.schedule('queue-charge-notices', '17 * * * *', 'select notifications.queue_charge_notices()');
select cron.schedule('wake-notifications-worker', '* * * * *', 'select notifications.wake_worker()');
select cron.schedule('purge-notifications', '41 9 * * *', 'select notifications.purge_old()');
