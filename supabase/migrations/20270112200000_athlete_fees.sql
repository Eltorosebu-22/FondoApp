-- Mensualidades (ADR-069 y ADR-081): el coach anota cuánto y cada cuánto le paga cada atleta, y sus pagos.
--
-- Es una libreta: Afondo no cobra ni toca el dinero. Solo la ve el coach; ni el atleta ni el admin.
-- Montos en centavos de peso mexicano. Repetible: se puede correr más de una vez.

create table if not exists roster.athlete_fees (
  tenant_id       uuid        not null references roster.coaches (tenant_id) on delete cascade,
  athlete_user_id uuid        not null,
  amount_cents    integer     not null check (amount_cents between 1 and 100000000),
  every_unit      text        not null check (every_unit in ('day', 'week', 'month', 'year', 'once', 'class')),
  every_count     smallint    not null default 1 check (every_count between 1 and 365),
  due_on          date,
  due_day         smallint    check (due_day between 1 and 31),
  credit_cents    integer     not null default 0,
  version         integer     not null default 1,
  updated_at      timestamptz not null default now(),
  primary key (tenant_id, athlete_user_id),
  constraint fees_credit check (credit_cents >= 0 and credit_cents < amount_cents),
  constraint fees_count check (every_unit not in ('once', 'class') or every_count = 1),
  constraint fees_due check (case every_unit when 'class' then due_on is null when 'once' then true else due_on is not null end)
);
comment on column roster.athlete_fees.every_unit is 'once = pago único. class = paga cada vez que entrena, sin vencimiento.';
comment on column roster.athlete_fees.due_on is 'Lo más viejo que falta por pagar. En pago único, vacío = ya pagó.';
comment on column roster.athlete_fees.due_day is 'Día del mes acordado: quien paga el 31 vuelve al 31 después de febrero.';
comment on column roster.athlete_fees.credit_cents is 'Lo que ya dio de lo que vence en due_on.';

create table if not exists roster.athlete_payments (
  id              uuid        primary key,
  tenant_id       uuid        not null references roster.coaches (tenant_id) on delete cascade,
  athlete_user_id uuid        not null,
  amount_cents    integer     not null check (amount_cents between 1 and 100000000),
  paid_on         date        not null,
  method          text        not null check (method in ('transfer', 'cash', 'other')),
  due_before      date,
  day_before      smallint,
  credit_before   integer     not null,
  due_after       date,
  credit_after    integer     not null,
  created_at      timestamptz not null default clock_timestamp(),
  voided_at       timestamptz
);
comment on table roster.athlete_payments is 'No se edita ni se borra: se anula y se anota otro.';
comment on column roster.athlete_payments.id is 'Lo pone la app: un reintento no lo anota dos veces.';
comment on column roster.athlete_payments.due_before is 'Cómo estaba la mensualidad antes y después, para regresarla si se anula.';
create index if not exists athlete_payments_athlete_idx on roster.athlete_payments (tenant_id, athlete_user_id, created_at desc);
create index if not exists athlete_payments_paid_idx on roster.athlete_payments (tenant_id, paid_on) where voided_at is null;

alter table roster.athlete_fees     enable row level security;
alter table roster.athlete_payments enable row level security;
revoke all on roster.athlete_fees, roster.athlete_payments from public, anon, authenticated, service_role;
grant select on roster.athlete_fees, roster.athlete_payments to authenticated;

-- Solo su coach.
drop policy if exists athlete_fees_select on roster.athlete_fees;
create policy athlete_fees_select on roster.athlete_fees for select to authenticated
  using ((select identity.is_active_user()) and tenant_id in (
    select c.tenant_id from roster.coaches c where c.coach_user_id = (select auth.uid())));
drop policy if exists athlete_payments_select on roster.athlete_payments;
create policy athlete_payments_select on roster.athlete_payments for select to authenticated
  using ((select identity.is_active_user()) and tenant_id in (
    select c.tenant_id from roster.coaches c where c.coach_user_id = (select auth.uid())));

-- Sin plan se ven, pero no se cambian.
create or replace trigger athlete_fees_require_plan before insert or update on roster.athlete_fees
  for each row execute function roster.require_plan();
create or replace trigger athlete_payments_require_plan before insert or update on roster.athlete_payments
  for each row execute function roster.require_plan();

-- Bitácora sin montos: el admin la lee.
create or replace trigger audit_athlete_fees after insert or update or delete on roster.athlete_fees
  for each row execute function audit.record_change('athlete_user_id', 'tenant_id', 'every_unit', 'every_count', 'due_on');
create or replace trigger audit_athlete_payments after insert or update on roster.athlete_payments
  for each row execute function audit.record_change('id', 'tenant_id', 'athlete_user_id', 'paid_on', 'voided_at');


-- =============================================================================
-- Funciones internas
-- =============================================================================

-- El vencimiento que sigue. Del 31 de enero pasa al 28 de febrero y luego al 31 de marzo.
create or replace function roster.next_due(p_due date, p_unit text, p_count integer, p_day integer, p_times integer)
returns date language sql immutable set search_path = '' as $$
  select case p_unit
    when 'day'  then p_due + p_count * p_times
    when 'week' then p_due + 7 * p_count * p_times
    when 'month' then m.first + least(p_day, extract(day from m.first + interval '1 month' - interval '1 day')::integer) - 1
    when 'year'  then m.first + least(p_day, extract(day from m.first + interval '1 month' - interval '1 day')::integer) - 1
  end
  from (select (date_trunc('month', p_due::timestamp)
    + make_interval(months => p_count * p_times * case p_unit when 'year' then 12 when 'month' then 1 else 0 end))::date as first) m;
$$;

-- El tenant de quien llama, solo si es coach activo de ese atleta (activo o congelado).
create or replace function roster.lock_my_athlete(p_athlete_user_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid;
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select r.tenant_id into v_tenant
  from roster.coaching_relationships r join roster.coaches c on c.tenant_id = r.tenant_id
  where c.coach_user_id = auth.uid() and r.athlete_user_id = p_athlete_user_id
    and r.status in ('active', 'frozen') and r.deleted_at is null
  for update of r;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return v_tenant;
end;
$$;

-- Al terminar la relación se detienen los vencimientos. Los pagos anotados se quedan.
create or replace function roster.stop_fee()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from roster.athlete_fees where tenant_id = new.tenant_id and athlete_user_id = new.athlete_user_id;
  return null;
end;
$$;
create or replace trigger relationships_stop_fee after update on roster.coaching_relationships
  for each row when (new.status = 'ended' and old.status <> 'ended') execute function roster.stop_fee();


-- =============================================================================
-- RPC del coach
-- =============================================================================

-- Cuánto, cada cuánto y cuándo le toca. p_expected_version: null si aún no tenía.
create or replace function roster.set_athlete_fee(
  p_athlete_user_id uuid, p_amount_cents integer, p_every_unit text, p_every_count integer,
  p_due_on date, p_expected_version integer
)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := roster.lock_my_athlete(p_athlete_user_id);
  v_fee    roster.athlete_fees;
begin
  select * into v_fee from roster.athlete_fees
  where tenant_id = v_tenant and athlete_user_id = p_athlete_user_id for update;
  if v_fee.version is distinct from p_expected_version then
    raise exception 'La mensualidad cambió en otro dispositivo' using errcode = 'PT409';
  end if;
  if p_amount_cents is null or p_amount_cents not between 1 and 100000000
     or p_every_unit is null or p_every_unit not in ('day', 'week', 'month', 'year', 'once', 'class')
     or p_every_count is null or p_every_count not between 1 and 365
     or (p_every_unit = 'class') <> (p_due_on is null)
     or p_due_on not between current_date - 1100 and current_date + 1100 then
    raise exception 'Revisa el monto, cada cuánto y la fecha' using errcode = '22023';
  end if;

  insert into roster.athlete_fees as f (tenant_id, athlete_user_id, amount_cents, every_unit, every_count, due_on, due_day)
  values (v_tenant, p_athlete_user_id, p_amount_cents, p_every_unit,
    case when p_every_unit in ('once', 'class') then 1 else p_every_count end, p_due_on, extract(day from p_due_on))
  on conflict (tenant_id, athlete_user_id) do update set
    amount_cents = excluded.amount_cents, every_unit = excluded.every_unit, every_count = excluded.every_count,
    due_on = excluded.due_on,
    due_day = case when f.due_on is not distinct from excluded.due_on then f.due_day else excluded.due_day end,
    -- Lo que ya dio a cuenta se conserva, salvo que ahora pague por clase.
    credit_cents = case when excluded.every_unit = 'class' then 0 else least(f.credit_cents, excluded.amount_cents - 1) end,
    version = f.version + 1, updated_at = now()
  returning * into v_fee;

  insert into roster.outbox (event_type, tenant_id, payload)
  values ('AthleteFeeSet', v_tenant, jsonb_build_object('tenant_id', v_tenant, 'athlete_user_id', p_athlete_user_id));
  return v_fee.version;
end;
$$;

-- Deja de llevarle mensualidad. Sus pagos se quedan.
create or replace function roster.remove_athlete_fee(p_athlete_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := roster.lock_my_athlete(p_athlete_user_id);
begin
  if exists (select 1 from roster.entitlements where tenant_id = v_tenant and plan_code = 'none') then
    raise exception 'Tu cuenta no tiene un plan activo' using errcode = 'PT402';
  end if;
  delete from roster.athlete_fees where tenant_id = v_tenant and athlete_user_id = p_athlete_user_id;
end;
$$;

-- Anota un pago. Primero cubre lo más viejo.
--   p_is_complete: pagó menos, pero el coach lo da por completo (un descuento).
--   p_next_due:    el coach movió la fecha que sigue. null = la que toca.
create or replace function roster.record_athlete_payment(
  p_id uuid, p_athlete_user_id uuid, p_amount_cents integer, p_paid_on date, p_method text,
  p_expected_version integer, p_is_complete boolean default false, p_next_due date default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := roster.lock_my_athlete(p_athlete_user_id);
  v_fee    roster.athlete_fees;
  v_old    roster.athlete_payments;
  v_total  bigint;
  v_times  integer := 0;
  v_due    date;
  v_day    smallint;
  v_credit integer := 0;
begin
  select * into v_old from roster.athlete_payments where id = p_id;
  if found then
    if v_old.tenant_id = v_tenant and v_old.athlete_user_id = p_athlete_user_id then return; end if;  -- reintento
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  select * into v_fee from roster.athlete_fees
  where tenant_id = v_tenant and athlete_user_id = p_athlete_user_id for update;
  if not found or v_fee.version is distinct from p_expected_version then
    raise exception 'La mensualidad cambió en otro dispositivo' using errcode = 'PT409';
  end if;
  if p_id is null or p_amount_cents is null or p_amount_cents not between 1 and 100000000
     or p_method is null or p_method not in ('transfer', 'cash', 'other')
     or p_paid_on is null or p_paid_on not between current_date - 1100 and current_date + 1
     or (p_next_due is not null and (v_fee.every_unit in ('once', 'class')
         or p_next_due not between current_date - 1100 and current_date + 1100)) then
    raise exception 'Revisa el monto y las fechas' using errcode = '22023';
  end if;

  v_due := v_fee.due_on;
  v_day := v_fee.due_day;
  if v_fee.due_on is not null then
    v_total := v_fee.credit_cents::bigint + p_amount_cents;
    v_times := v_total / v_fee.amount_cents;
    v_credit := v_total % v_fee.amount_cents;
    if v_times = 0 and p_is_complete then
      v_times := 1;
      v_credit := 0;
    end if;
    if v_times > 60 then
      raise exception 'Ese pago cubre demasiado tiempo. Revisa el monto.' using errcode = '22023';
    end if;
    if v_fee.every_unit = 'once' then
      if v_times > 0 then v_due := null; v_credit := 0; end if;
    elsif v_times > 0 then
      v_due := roster.next_due(v_fee.due_on, v_fee.every_unit, v_fee.every_count, v_fee.due_day, v_times);
    end if;
    if p_next_due is distinct from v_due and p_next_due is not null then
      v_due := p_next_due;
      v_day := extract(day from p_next_due);
    end if;
  end if;

  insert into roster.athlete_payments (id, tenant_id, athlete_user_id, amount_cents, paid_on, method,
    due_before, day_before, credit_before, due_after, credit_after)
  values (p_id, v_tenant, p_athlete_user_id, p_amount_cents, p_paid_on, p_method,
    v_fee.due_on, v_fee.due_day, v_fee.credit_cents, v_due, v_credit);
  update roster.athlete_fees set due_on = v_due, due_day = v_day, credit_cents = v_credit,
    version = version + 1, updated_at = now()
  where tenant_id = v_tenant and athlete_user_id = p_athlete_user_id;

  insert into roster.outbox (event_type, tenant_id, payload)
  values ('AthletePaymentRecorded', v_tenant, jsonb_build_object('tenant_id', v_tenant, 'athlete_user_id', p_athlete_user_id, 'payment_id', p_id));
end;
$$;

-- Anula un pago. Si es el último y nada cambió después, el vencimiento regresa a como estaba.
-- Devuelve si regresó: si no, el coach revisa la fecha.
create or replace function roster.void_athlete_payment(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_pay    roster.athlete_payments;
  v_tenant uuid;
begin
  select * into v_pay from roster.athlete_payments where id = p_id;
  v_tenant := roster.lock_my_athlete(v_pay.athlete_user_id);
  if v_tenant is distinct from v_pay.tenant_id then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  update roster.athlete_payments set voided_at = now() where id = p_id and voided_at is null;
  if not found then return false; end if;  -- ya estaba anulado

  insert into roster.outbox (event_type, tenant_id, payload)
  values ('AthletePaymentVoided', v_tenant, jsonb_build_object('tenant_id', v_tenant, 'athlete_user_id', v_pay.athlete_user_id, 'payment_id', p_id));

  if exists (select 1 from roster.athlete_payments
      where tenant_id = v_tenant and athlete_user_id = v_pay.athlete_user_id and voided_at is null and created_at > v_pay.created_at) then
    return false;
  end if;
  update roster.athlete_fees set due_on = v_pay.due_before, due_day = v_pay.day_before,
    credit_cents = least(v_pay.credit_before, amount_cents - 1), version = version + 1, updated_at = now()
  where tenant_id = v_tenant and athlete_user_id = v_pay.athlete_user_id
    and due_on is not distinct from v_pay.due_after and credit_cents = v_pay.credit_after
    and (every_unit = 'class') = (v_pay.due_before is null);
  return found;
end;
$$;

revoke all on function roster.next_due(date, text, integer, integer, integer), roster.lock_my_athlete(uuid), roster.stop_fee(),
  roster.set_athlete_fee(uuid, integer, text, integer, date, integer), roster.remove_athlete_fee(uuid),
  roster.record_athlete_payment(uuid, uuid, integer, date, text, integer, boolean, date), roster.void_athlete_payment(uuid)
from public, anon, authenticated, service_role;
grant execute on function roster.set_athlete_fee(uuid, integer, text, integer, date, integer), roster.remove_athlete_fee(uuid),
  roster.record_athlete_payment(uuid, uuid, integer, date, text, integer, boolean, date), roster.void_athlete_payment(uuid)
to authenticated;
