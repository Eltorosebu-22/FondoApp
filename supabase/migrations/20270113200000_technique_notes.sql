-- Migración 27 · Apuntes de técnica (ADR-071, ADR-084)
-- El coach deja escrito qué corregir en un ejercicio de su atleta. El video va por WhatsApp: aquí no se guarda.
-- El apunte vive aparte del snapshot, que no cambia.

create table if not exists delivery.technique_notes (
  id              uuid        primary key,
  tenant_id       uuid        not null references delivery.coaches (tenant_id) on delete cascade,
  athlete_user_id uuid        not null,
  exercise_id     uuid        not null,
  exercise_name   text        not null,
  body            text        not null check (char_length(body) between 1 and 500),
  shared          boolean     not null default true,
  created_at      timestamptz not null default clock_timestamp(),
  ended_at        timestamptz
);
comment on table delivery.technique_notes is 'No se edita: uno nuevo reemplaza al anterior, que queda para el coach.';
comment on column delivery.technique_notes.id is 'Lo pone la app: un reintento no lo guarda dos veces.';
comment on column delivery.technique_notes.shared is 'false cuando dejan de entrenar: lo conserva solo el atleta.';
comment on column delivery.technique_notes.ended_at is 'null = es el que ve el atleta. Con fecha: lo quitaron o hay uno más nuevo.';
-- Uno vigente por ejercicio, atleta y coach.
create unique index if not exists technique_notes_current_idx
  on delivery.technique_notes (athlete_user_id, tenant_id, exercise_id) where ended_at is null;
create index if not exists technique_notes_coach_idx
  on delivery.technique_notes (tenant_id, athlete_user_id, created_at desc) where shared;

alter table delivery.technique_notes enable row level security;
revoke all on delivery.technique_notes from public, anon, authenticated, service_role;
grant select on delivery.technique_notes to authenticated;

-- El atleta: solo los vigentes. El coach: los que escribió, mientras entrenen juntos (activo o congelado).
drop policy if exists technique_notes_select on delivery.technique_notes;
create policy technique_notes_select on delivery.technique_notes for select to authenticated
  using ((select identity.is_active_user()) and (
    (athlete_user_id = (select auth.uid()) and ended_at is null)
    or (shared and (tenant_id, athlete_user_id) in (
      select a.tenant_id, a.athlete_user_id from delivery.athlete_access a
      join delivery.coaches c on c.tenant_id = a.tenant_id
      where c.coach_user_id = (select auth.uid()) and a.status <> 'ended'))));

-- La bitácora no guarda el texto.
create or replace trigger audit_technique_notes after insert or update or delete on delivery.technique_notes
  for each row execute function audit.record_change('id', 'tenant_id', 'athlete_user_id', 'exercise_id', 'shared', 'ended_at');


-- =============================================================================
-- Funciones
-- =============================================================================

-- El tenant de quien llama, solo si ese atleta está activo con él. Sin plan todos están congelados.
-- Bloquea la fila: dos equipos a la vez pasan uno tras otro.
create or replace function delivery.lock_my_active_athlete(p_athlete_user_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid;
begin
  if not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select a.tenant_id into v_tenant
  from delivery.athlete_access a join delivery.coaches c on c.tenant_id = a.tenant_id
  where c.coach_user_id = auth.uid() and a.athlete_user_id = p_athlete_user_id and a.status = 'active'
  for update of a;
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return v_tenant;
end;
$$;

create or replace function delivery.save_technique_note(p_id uuid, p_athlete_user_id uuid, p_exercise_id uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := delivery.lock_my_active_athlete(p_athlete_user_id);
  v_body   text := btrim(coalesce(p_body, ''), E' \t\r\n');
  v_name   text;
  v_old    delivery.technique_notes;
begin
  if p_id is null or char_length(v_body) not between 1 and 500 then
    raise exception 'Escribe el apunte, de hasta 500 letras' using errcode = '22023';
  end if;
  select * into v_old from delivery.technique_notes where id = p_id;
  if found then
    if v_old.tenant_id = v_tenant and v_old.athlete_user_id = p_athlete_user_id
       and v_old.exercise_id = p_exercise_id and v_old.body = v_body then return; end if;  -- reintento
    raise exception 'Id inválido' using errcode = '22023';
  end if;
  if not ops.check_rate_limit('delivery.technique_note:' || auth.uid()::text, 200, 3600) then
    raise exception 'Demasiados cambios. Intenta más tarde' using errcode = '54000';
  end if;
  -- De Afondo o del coach.
  select r.name into v_name from training.exercise_ref(p_exercise_id) r where r.tenant_id is null or r.tenant_id = v_tenant;
  if v_name is null then
    raise exception 'El ejercicio ya no existe' using errcode = 'P0002';
  end if;

  update delivery.technique_notes set ended_at = clock_timestamp()
  where athlete_user_id = p_athlete_user_id and tenant_id = v_tenant and exercise_id = p_exercise_id and ended_at is null;
  insert into delivery.technique_notes (id, tenant_id, athlete_user_id, exercise_id, exercise_name, body)
  values (p_id, v_tenant, p_athlete_user_id, p_exercise_id, v_name, v_body);
  insert into delivery.outbox (event_type, tenant_id, payload)
  values ('TechniqueNoteSaved', v_tenant, jsonb_build_object('tenant_id', v_tenant,
    'athlete_user_id', p_athlete_user_id, 'exercise_id', p_exercise_id, 'note_id', p_id));
end;
$$;

-- El atleta deja de verlo; al coach le queda en la lista de anteriores.
create or replace function delivery.remove_technique_note(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_note   delivery.technique_notes;
  v_tenant uuid;
begin
  select * into v_note from delivery.technique_notes where id = p_id and shared;
  v_tenant := delivery.lock_my_active_athlete(v_note.athlete_user_id);
  if v_note.tenant_id is distinct from v_tenant then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  update delivery.technique_notes set ended_at = clock_timestamp() where id = p_id and ended_at is null;
end;
$$;

-- Reemplaza la de la migración 23: además, el coach deja de ver sus apuntes. No regresan si el atleta vuelve.
create or replace function delivery.on_relationship_changed(
  p_event_id uuid, p_event_type text, p_tenant_id uuid, p_payload jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_athlete uuid := (p_payload ->> 'athlete_user_id')::uuid;
begin
  insert into delivery.inbox (event_id, event_type) values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  if not found then return; end if;

  insert into delivery.athlete_access as a (tenant_id, athlete_user_id, status, version)
  values (p_tenant_id, v_athlete, p_payload ->> 'status', (p_payload ->> 'version')::integer)
  on conflict (tenant_id, athlete_user_id) do update set
    status = excluded.status, version = excluded.version, updated_at = now()
  where a.version < excluded.version;
  if not found then return; end if;  -- evento viejo que llegó tarde

  if p_payload ->> 'status' = 'ended' then
    delete from delivery.assignments where tenant_id = p_tenant_id and athlete_user_id = v_athlete;
    delete from delivery.program_enrollments where tenant_id = p_tenant_id and athlete_user_id = v_athlete;
    update delivery.workout_logs set shared = false, updated_at = now()
    where tenant_id = p_tenant_id and athlete_user_id = v_athlete and shared;
    delete from delivery.technique_notes where tenant_id = p_tenant_id and athlete_user_id = v_athlete and ended_at is not null;
    update delivery.technique_notes set shared = false
    where tenant_id = p_tenant_id and athlete_user_id = v_athlete and shared;
  end if;
end;
$$;

revoke all on function delivery.lock_my_active_athlete(uuid), delivery.save_technique_note(uuid, uuid, uuid, text),
  delivery.remove_technique_note(uuid), delivery.on_relationship_changed(uuid, text, uuid, jsonb)
from public, anon, authenticated, service_role;
grant execute on function delivery.save_technique_note(uuid, uuid, uuid, text), delivery.remove_technique_note(uuid)
to authenticated;
