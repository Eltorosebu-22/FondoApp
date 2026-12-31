-- Migración 29 · Permiso para datos sensibles y cerrar la cuenta (ADR-088)
--
-- 1. Sin permiso del atleta no se guardan esfuerzo, músculos que sintió ni notas. Lo demás sí.
-- 2. El atleta cierra su cuenta: se desconecta al momento, tiene 30 días para volver y después se borra.
--    Las cuentas de coach y admin no se cierran aquí.
-- Repetible: se puede correr más de una vez.

-- =============================================================================
-- DELIVERY: permiso para datos sensibles
-- =============================================================================

-- Cada respuesta es una fila: es la prueba de qué aceptó y cuándo. Vale la más nueva.
create table if not exists delivery.sensitive_consents (
  id              uuid        primary key,
  athlete_user_id uuid        not null,
  granted         boolean     not null,
  text_version    text        not null check (text_version ~ '^[a-z0-9.-]{1,40}$'),
  created_at      timestamptz not null default clock_timestamp()
);
comment on column delivery.sensitive_consents.id is 'Lo pone la app: un reintento no lo anota dos veces.';
create index if not exists sensitive_consents_athlete_idx on delivery.sensitive_consents (athlete_user_id, created_at desc);
alter table delivery.sensitive_consents enable row level security;
revoke all on delivery.sensitive_consents from public, anon, authenticated, service_role;
grant select on delivery.sensitive_consents to authenticated;
drop policy if exists sensitive_consents_select on delivery.sensitive_consents;
create policy sensitive_consents_select on delivery.sensitive_consents for select to authenticated
  using (athlete_user_id = (select auth.uid()));

create or replace function delivery.block_consent_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'El permiso no se edita ni se borra: se anota otro' using errcode = '42501';
end;
$$;
create or replace trigger sensitive_consents_immutable before update or delete on delivery.sensitive_consents
  for each row execute function delivery.block_consent_change();

create or replace function delivery.set_sensitive_consent(p_id uuid, p_granted boolean, p_text_version text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_id is null or p_granted is null or p_text_version is null or p_text_version !~ '^[a-z0-9.-]{1,40}$' then
    raise exception 'Permiso inválido' using errcode = '22023';
  end if;
  if not ops.check_rate_limit('delivery.consent:' || auth.uid()::text, 30, 3600) then
    raise exception 'Demasiados intentos. Intenta más tarde' using errcode = '54000';
  end if;
  insert into delivery.sensitive_consents (id, athlete_user_id, granted, text_version)
  values (p_id, auth.uid(), p_granted, p_text_version) on conflict (id) do nothing;
end;
$$;

create or replace function delivery.has_sensitive_consent(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select c.granted from delivery.sensitive_consents c
    where c.athlete_user_id = p_user order by c.created_at desc limit 1), false);
$$;

-- Se guarda la rutina sin esos datos, en vez de rechazarla: lo que entrenó no se pierde.
-- Si retiró el permiso y corrige una rutina de antes, lo que ya estaba no cambia.
create or replace function delivery.strip_sensitive()
returns trigger language plpgsql set search_path = '' as $$
begin
  if delivery.has_sensitive_consent(new.athlete_user_id) then return new; end if;
  if tg_table_name = 'set_results' then
    new.rir := null;
  elsif tg_op = 'INSERT' then
    new.rpe := null; new.notes := null; new.felt := '{}';
  else
    new.rpe := old.rpe; new.notes := old.notes; new.felt := old.felt;
  end if;
  return new;
end;
$$;
create or replace trigger strip_sensitive before insert or update of rpe, notes, felt on delivery.workout_logs
  for each row execute function delivery.strip_sensitive();
create or replace trigger strip_sensitive before insert or update of rir on delivery.set_results
  for each row when (new.rir is not null) execute function delivery.strip_sensitive();


-- =============================================================================
-- IDENTITY: cerrar, volver y borrar
-- =============================================================================

alter table identity.profiles add column if not exists closes_at timestamptz;
comment on column identity.profiles.closes_at is 'Cerró su cuenta: ese día se borra. Antes puede volver.';
alter table identity.profiles drop constraint if exists profiles_status_check;
alter table identity.profiles add constraint profiles_status_check check (status in ('active', 'closing', 'deactivated'));
alter table identity.profiles drop constraint if exists profiles_closing_check;
alter table identity.profiles add constraint profiles_closing_check check ((status = 'closing') = (closes_at is not null));
create index if not exists profiles_closing_idx on identity.profiles (closes_at) where status = 'closing';

-- `closing` no es `active`: ninguna otra función la deja pasar.
-- UserDeactivated ya hace lo demás: termina sus relaciones, cancela sus citas y quita sus avisos.
create or replace function identity.close_my_account()
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  v_row identity.profiles;
begin
  select * into v_row from identity.profiles where user_id = auth.uid() for update;
  if v_row.status = 'closing' then return v_row.closes_at; end if;  -- reintento
  if v_row.user_id is null or v_row.status <> 'active' then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if exists (select 1 from identity.user_roles where user_id = v_row.user_id and role <> 'athlete') then
    raise exception 'Esta cuenta también es de coach. Para cerrarla, escríbenos' using errcode = '22023';
  end if;
  update identity.profiles set status = 'closing', closes_at = now() + interval '30 days', updated_at = now()
  where user_id = v_row.user_id returning * into v_row;
  insert into identity.outbox (event_type, payload)
  values ('UserDeactivated', jsonb_build_object('user_id', v_row.user_id));
  return v_row.closes_at;
end;
$$;

-- Vuelve con su historial. Con su coach se conecta otra vez.
create or replace function identity.reopen_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row identity.profiles;
begin
  select * into v_row from identity.profiles where user_id = auth.uid() for update;
  if v_row.status = 'active' then return; end if;  -- reintento
  if v_row.user_id is null or v_row.status <> 'closing' or v_row.closes_at <= now() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  update identity.profiles set status = 'active', closes_at = null, updated_at = now() where user_id = v_row.user_id;
end;
$$;

-- Cada día. Identity borra lo suyo y avisa; cada módulo borra lo que tiene. Se quedan las pruebas de lo que
-- aceptó, sin nombre ni correo (ADR-060).
create or replace function identity.erase_closed()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  for v_user in select p.user_id from identity.profiles p
    where p.status = 'closing' and p.closes_at <= now()
      and not exists (select 1 from identity.user_roles r where r.user_id = p.user_id and r.role <> 'athlete')
    order by p.closes_at limit 200 for update skip locked
  loop
    insert into identity.outbox (event_type, payload) values ('AccountErased', jsonb_build_object('user_id', v_user));
    delete from identity.athlete_access where athlete_user_id = v_user;
    delete from identity.request_access where athlete_user_id = v_user;
    delete from auth.users where id = v_user;  -- se lleva perfil, roles y sesiones
  end loop;
end;
$$;


-- =============================================================================
-- Lo que borra cada módulo
-- =============================================================================

create or replace function delivery.on_account_erased(p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (p_payload ->> 'user_id')::uuid;
begin
  insert into delivery.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  delete from delivery.workout_logs where athlete_user_id = v_user;  -- y sus series
  delete from delivery.athlete_maxes where athlete_user_id = v_user;
  delete from delivery.technique_notes where athlete_user_id = v_user;
  delete from delivery.assignments where athlete_user_id = v_user;
  delete from delivery.program_enrollments where athlete_user_id = v_user;
  delete from delivery.athlete_access where athlete_user_id = v_user;
end;
$$;

-- Los pagos que anotó su coach se quedan: son la cuenta del coach. Solo llevan un id que ya no lleva a nadie.
create or replace function roster.on_account_erased(p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (p_payload ->> 'user_id')::uuid;
begin
  insert into roster.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  delete from roster.athlete_fees where athlete_user_id = v_user;
  delete from roster.coaching_requests where athlete_user_id = v_user;
  delete from roster.coaching_relationships where athlete_user_id = v_user;
end;
$$;

create or replace function scheduling.on_account_erased(p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (p_payload ->> 'user_id')::uuid;
begin
  insert into scheduling.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  delete from scheduling.appointments where athlete_user_id = v_user;
  delete from scheduling.athlete_limits where athlete_user_id = v_user;
  delete from scheduling.athlete_access where athlete_user_id = v_user;
end;
$$;

create or replace function notifications.on_account_erased(p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (p_payload ->> 'user_id')::uuid;
begin
  insert into notifications.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  delete from notifications.deliveries where user_id = v_user;
  delete from notifications.notices where user_id = v_user;
  delete from notifications.preferences where user_id = v_user;
  delete from notifications.push_tokens where user_id = v_user;
end;
$$;

create or replace function coaching.on_account_erased(p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (p_payload ->> 'user_id')::uuid;
begin
  insert into coaching.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  delete from coaching.blocks where user_id = v_user;
  delete from coaching.reports where reporter_user_id = v_user;
  delete from coaching.athlete_access where athlete_user_id = v_user;
end;
$$;

create or replace function training.on_account_erased(p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into training.inbox (event_id, event_type) values (p_event_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return; end if;
  delete from training.athlete_access where athlete_user_id = (p_payload ->> 'user_id')::uuid;
end;
$$;


-- =============================================================================
-- Grants, bitácora, eventos y tarea diaria
-- =============================================================================

revoke all on function
  delivery.block_consent_change(), delivery.set_sensitive_consent(uuid, boolean, text), delivery.has_sensitive_consent(uuid),
  delivery.strip_sensitive(), delivery.on_account_erased(uuid, text, uuid, jsonb),
  identity.close_my_account(), identity.reopen_my_account(), identity.erase_closed(),
  roster.on_account_erased(uuid, text, uuid, jsonb), scheduling.on_account_erased(uuid, text, uuid, jsonb),
  notifications.on_account_erased(uuid, text, uuid, jsonb), coaching.on_account_erased(uuid, text, uuid, jsonb),
  training.on_account_erased(uuid, text, uuid, jsonb)
from public, anon, authenticated, service_role;
grant execute on function
  delivery.set_sensitive_consent(uuid, boolean, text), identity.close_my_account(), identity.reopen_my_account()
to authenticated;

insert into ops.event_handlers (event_type, consumer, handler_function)
select 'AccountErased', m, 'on_account_erased'
from unnest(array['delivery', 'roster', 'scheduling', 'notifications', 'coaching', 'training']) m
on conflict (event_type, consumer) do update set handler_function = excluded.handler_function;

select cron.schedule('erase-closed-accounts', '47 9 * * *', 'select identity.erase_closed()');
