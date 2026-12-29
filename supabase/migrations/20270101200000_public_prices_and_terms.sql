-- =============================================================================
-- Precios a la vista y prueba de aceptación de términos (ADR-057)
-- 1. Cualquiera, sin cuenta, puede leer nombre, precio y tope de atletas de los planes activos.
-- 2. Al crear la cuenta se guarda qué versión de los términos aceptó y cuándo. No se edita ni se borra.
-- =============================================================================

-- ---------- 1. Precios ----------

-- Única función que `anon` puede ejecutar. SECURITY DEFINER para no darle acceso a la tabla:
-- las columnas de aquí son las únicas que salen.
create or replace function public.get_public_prices()
returns table (code text, name text, max_athletes integer, price_month_cents integer, price_year_cents integer)
language sql
stable
security definer
set search_path = ''
as $$
  select p.code, p.name, p.max_athletes, p.price_month_cents, p.price_year_cents
  from billing.plans p
  where p.is_active
  order by p.position;
$$;
revoke all on function public.get_public_prices() from public, anon, authenticated, service_role;
grant execute on function public.get_public_prices() to anon, authenticated;


-- ---------- 2. Aceptación de términos ----------

-- Sin llave hacia auth.users: la prueba sobrevive aunque la cuenta se borre.
create table if not exists identity.terms_acceptances (
  user_id       uuid        not null,
  terms_version text        not null check (terms_version ~ '^[a-z0-9.-]{1,40}$'),
  accepted_at   timestamptz not null default now(),
  primary key (user_id, terms_version)
);
alter table identity.terms_acceptances enable row level security;
revoke all on identity.terms_acceptances from public, anon, authenticated, service_role;
grant select on identity.terms_acceptances to authenticated;

drop policy if exists terms_acceptances_select on identity.terms_acceptances;
create policy terms_acceptances_select on identity.terms_acceptances
  for select to authenticated
  using (user_id = (select auth.uid()) or (select identity.is_admin()));

create or replace function identity.block_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'La aceptación de términos no se edita ni se borra' using errcode = '42501';
end;
$$;
revoke all on function identity.block_change() from public, anon, authenticated, service_role;
create or replace trigger terms_acceptances_immutable before update or delete on identity.terms_acceptances
  for each row execute function identity.block_change();

-- Igual que antes; solo se agrega el paso de los términos.
create or replace function identity.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_terms text := new.raw_user_meta_data ->> 'terms_version';
begin
  insert into identity.profiles (user_id, full_name)
  values (
    new.id,
    left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name',
                        new.raw_user_meta_data ->> 'name', '')), 120)
  )
  on conflict (user_id) do nothing;

  -- El rol nunca sale de los metadatos: el usuario puede escribirlos.
  insert into identity.user_roles (user_id, role)
  values (new.id, 'athlete')
  on conflict (user_id, role) do nothing;

  -- La fecha la pone la base, no el navegador. Una versión con forma rara no tumba el registro.
  if v_terms ~ '^[a-z0-9.-]{1,40}$' then
    insert into identity.terms_acceptances (user_id, terms_version)
    values (new.id, v_terms)
    on conflict do nothing;
  end if;

  insert into identity.outbox (event_type, payload)
  values ('UserRegistered', jsonb_build_object('user_id', new.id));

  return null;
end;
$$;
