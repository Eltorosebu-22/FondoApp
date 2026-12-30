-- Tipos de rutina: lista más larga, tipos propios del coach y cuáles le salen (ADR-068).
--
-- Un tipo propio vive en la misma tabla que los de Afondo, con tenant_id (igual que los ejercicios).
-- Su código se genera solo con letras: así cabe en las columnas discipline_code que ya existen.
-- Nada se borra: un tipo que ya no se usa se oculta y las rutinas que lo tenían lo conservan.
-- Repetible: se puede correr más de una vez.

alter table training.disciplines
  add column if not exists tenant_id uuid references training.coaches (tenant_id) on delete cascade;

insert into training.disciplines (code, name, position) values
  ('strength', 'Fuerza', 1), ('hypertrophy', 'Hipertrofia', 2), ('power', 'Potencia', 3),
  ('calisthenics', 'Calistenia', 4), ('functional', 'Funcional', 5), ('hybrid', 'Híbrido', 6),
  ('running', 'Carrera', 7), ('endurance', 'Resistencia', 8), ('mobility', 'Movilidad', 9)
on conflict (code) do update set name = excluded.name, position = excluded.position;

create unique index if not exists disciplines_name_idx
  on training.disciplines (tenant_id, lower(name)) nulls not distinct;

-- Tipos que el coach decidió no ver al elegir. Sin fila = le sale.
create table if not exists training.hidden_disciplines (
  tenant_id       uuid not null references training.coaches (tenant_id) on delete cascade,
  discipline_code text not null references training.disciplines (code) on delete cascade,
  primary key (tenant_id, discipline_code)
);
create index if not exists hidden_disciplines_code_idx on training.hidden_disciplines (discipline_code);


-- =============================================================================
-- Quién lee
-- =============================================================================

alter table training.hidden_disciplines enable row level security;
revoke all on training.hidden_disciplines from public, anon, authenticated, service_role;
grant select on training.hidden_disciplines to authenticated;

-- Los de Afondo los ve cualquiera con sesión; los propios, solo su coach.
drop policy if exists disciplines_select on training.disciplines;
create policy disciplines_select on training.disciplines
  for select to authenticated
  using (tenant_id is null or tenant_id in (
    select c.tenant_id from training.coaches c where c.coach_user_id = (select auth.uid())));

drop policy if exists hidden_disciplines_select on training.hidden_disciplines;
create policy hidden_disciplines_select on training.hidden_disciplines
  for select to authenticated
  using (tenant_id in (
    select c.tenant_id from training.coaches c where c.coach_user_id = (select auth.uid())));


-- =============================================================================
-- Funciones internas
-- =============================================================================

create or replace function training.discipline_name(p_code text)
returns text language sql stable security definer set search_path = '' as $$
  select name from training.disciplines where code = p_code;
$$;

-- "  Calistenia   con lastre " -> "Calistenia con lastre"
create or replace function training.clean_discipline_name(p_name text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if char_length(v_name) not between 2 and 30 then
    raise exception 'El nombre lleva de 2 a 30 letras' using errcode = '22023';
  end if;
  return v_name;
end;
$$;

-- Una rutina solo acepta tipos de Afondo o del mismo coach. Cubre crear, guardar y copiar.
create or replace function training.check_workout_discipline()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from training.disciplines d
      where d.code = new.discipline_code and (d.tenant_id is null or d.tenant_id = new.tenant_id)) then
    raise exception 'El tipo de rutina no existe' using errcode = '22023';
  end if;
  return new;
end;
$$;
create or replace trigger workouts_check_discipline
  before insert or update of discipline_code on training.workouts
  for each row execute function training.check_workout_discipline();


-- =============================================================================
-- RPC del coach
-- =============================================================================

-- Devuelve el código. Si el nombre ya existe, propio o de Afondo, no lo repite: solo lo vuelve a mostrar.
create or replace function training.create_discipline(p_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := training.creation_scope(false);
  v_name   text := training.clean_discipline_name(p_name);
  v_code   text;
begin
  select code into v_code from training.disciplines
  where lower(name) = lower(v_name) and (tenant_id is null or tenant_id = v_tenant)
  order by tenant_id nulls first limit 1;
  if found then
    delete from training.hidden_disciplines where tenant_id = v_tenant and discipline_code = v_code;
    return v_code;
  end if;
  if (select count(*) from training.disciplines where tenant_id = v_tenant) >= 30 then
    raise exception 'Puedes tener hasta 30 tipos propios. Cambia el nombre de uno que ya no uses.' using errcode = '54000';
  end if;
  v_code := 'own_' || translate(replace(gen_random_uuid()::text, '-', ''), '0123456789', 'ghijklmnop');
  insert into training.disciplines (code, name, position, tenant_id) values (v_code, v_name, 100, v_tenant);
  return v_code;
end;
$$;

-- Cambia el nombre en sus rutinas. Lo ya asignado conserva el nombre con el que se asignó.
create or replace function training.rename_discipline(p_code text, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := training.creation_scope(false);
  v_name   text := training.clean_discipline_name(p_name);
begin
  if not exists (select 1 from training.disciplines where code = p_code and tenant_id = v_tenant) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if exists (select 1 from training.disciplines where lower(name) = lower(v_name) and code <> p_code
      and (tenant_id is null or tenant_id = v_tenant)) then
    raise exception 'Ya tienes un tipo con ese nombre' using errcode = '23505';
  end if;
  update training.disciplines set name = v_name where code = p_code;
end;
$$;

-- El coach elige cuáles le salen. Siempre queda al menos uno. Repetirlo no falla.
create or replace function training.set_discipline_in_use(p_code text, p_in_use boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := training.creation_scope(false);
begin
  if p_in_use is null then
    raise exception 'Valor inválido' using errcode = '22023';
  end if;
  if not exists (select 1 from training.disciplines where code = p_code and (tenant_id is null or tenant_id = v_tenant)) then
    raise exception 'El tipo de rutina no existe' using errcode = 'P0002';
  end if;
  if p_in_use then
    delete from training.hidden_disciplines where tenant_id = v_tenant and discipline_code = p_code;
    return;
  end if;
  if not exists (select 1 from training.disciplines d
      where d.code <> p_code and (d.tenant_id is null or d.tenant_id = v_tenant)
        and not exists (select 1 from training.hidden_disciplines h where h.tenant_id = v_tenant and h.discipline_code = d.code)) then
    raise exception 'Deja al menos un tipo' using errcode = '22023';
  end if;
  insert into training.hidden_disciplines (tenant_id, discipline_code) values (v_tenant, p_code)
  on conflict do nothing;
end;
$$;


-- =============================================================================
-- El atleta recibe el nombre junto con su rutina, sin leer la lista del coach.
-- Mismas funciones de antes con una línea más: discipline_name.
-- =============================================================================

create or replace function training.get_workout(p_workout_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_row training.workouts;
begin
  select w.* into v_row from training.workouts w
  join training.coaches c on c.tenant_id = w.tenant_id
  where w.id = p_workout_id and identity.is_active_user() and (
    c.coach_user_id = v_uid
    or (w.deleted_at is null and w.visibility <> 'private' and exists (
          select 1 from training.athlete_access a
          where a.tenant_id = w.tenant_id and a.athlete_user_id = v_uid and a.status = 'active'))
    or (w.deleted_at is null and w.visibility = 'public' and c.is_listed
        and w.id not in (select training.removed_workouts())
        and w.tenant_id not in (select coaching.my_blocked_tenants())));
  if not found then
    raise exception 'La rutina no existe' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'workout', to_jsonb(v_row) - 'exercise_ids' - 'format_ids'
      || jsonb_build_object('discipline_name', training.discipline_name(v_row.discipline_code)),
    'exercises', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'name', e.name, 'group_code', e.group_code, 'equipment', e.equipment,
        'video_url', e.video_url, 'technique_notes', e.technique_notes,
        'muscles', coalesce((select jsonb_agg(jsonb_build_object(
              'code', m.code, 'region_code', m.region_code, 'role', em.role) order by em.role, m.position)
            from training.exercise_muscles em join training.muscles m on m.code = em.muscle_code
            where em.exercise_id = e.id), '[]'::jsonb)) order by e.name)
      from training.exercises e where e.id = any (v_row.exercise_ids)), '[]'::jsonb),
    'formats', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by f.name)
      from training.workout_formats f where f.id = any (v_row.format_ids)), '[]'::jsonb));
end;
$$;

create or replace function training.workout_snapshot(
  p_tenant uuid, p_workout_id uuid, out data jsonb, out version integer
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_row training.workouts;
begin
  select * into v_row from training.workouts
  where id = p_workout_id and tenant_id = p_tenant and deleted_at is null;
  if not found then
    raise exception 'La rutina no existe' using errcode = 'P0002';
  end if;
  if not jsonb_path_exists(v_row.content, '$.blocks[*].items[*]') then
    raise exception 'La rutina está vacía' using errcode = '22023';
  end if;
  version := v_row.version;
  data := jsonb_build_object(
    'title', v_row.title, 'objective', v_row.objective, 'discipline_code', v_row.discipline_code,
    'discipline_name', training.discipline_name(v_row.discipline_code),
    'difficulty', v_row.difficulty, 'est_duration_min', v_row.est_duration_min,
    'equipment', v_row.equipment, 'coach_notes', v_row.coach_notes, 'content', v_row.content,
    'exercises', training.exercises_json(v_row.exercise_ids),
    'formats', training.formats_json(v_row.format_ids));
end;
$$;


revoke all on function
  training.discipline_name(text), training.clean_discipline_name(text), training.check_workout_discipline(),
  training.create_discipline(text), training.rename_discipline(text, text), training.set_discipline_in_use(text, boolean)
from public, anon, authenticated, service_role;
grant execute on function
  training.create_discipline(text), training.rename_discipline(text, text), training.set_discipline_in_use(text, boolean)
to authenticated;
