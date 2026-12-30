-- Borrador de la rutina guardado en la base y ritmo por esfuerzo (ADR-072 y ADR-075).
--
-- El borrador vive aparte: la rutina no cambia hasta que el coach toca "Listo", y ahí se crea la versión.
-- Hay uno por rutina. Cada guardado cambia su `token`: quien trae uno viejo recibe un aviso (409)
-- y no borra lo que se hizo en otro equipo.
-- Repetible: se puede correr más de una vez.

-- =============================================================================
-- Ritmo por esfuerzo: suave, medio o fuerte. Es lo uno o lo otro, no junto con el ritmo exacto.
-- Misma función de antes con dos líneas más: pace_effort.
-- =============================================================================

create or replace function training.valid_item(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(v) <> 'object' then false else
    training.valid_key(v -> 'key')
    and coalesce(v ->> 'type' in ('exercise', 'cardio', 'interval', 'station', 'transition'), false)
    and (v ->> 'type' <> 'exercise' or v ? 'exercise_id')
    and not (v ? 'pace_effort' and v ? 'pace_ms_per_km')
    and not exists (select 1 from jsonb_each(v) e where not case e.key
      when 'key'                     then true
      when 'type'                    then true
      when 'exercise_id'             then training.valid_uuid(e.value)
      when 'alternative_exercise_id' then training.valid_uuid(e.value)
      when 'sets'          then training.valid_range(e.value, 1, 100)
      when 'reps'          then training.valid_reps(e.value)
      when 'load'          then training.valid_load(e.value)
      when 'rir'           then training.valid_range(e.value, 0, 10)
      when 'rpe'           then training.valid_range(e.value, 1, 10, true)
      when 'technique'     then training.valid_technique(e.value)
      when 'rounds'        then training.valid_range(e.value, 1, 100)
      when 'work_ms'       then training.valid_num(e.value, 1000, 86400000)
      when 'rest_ms'       then training.valid_num(e.value, 0, 3600000)
      when 'rest_after_ms' then training.valid_num(e.value, 0, 3600000)
      when 'duration_ms'   then training.valid_range(e.value, 1000, 86400000)
      when 'distance_m'    then training.valid_range(e.value, 1, 500000)
      when 'calories'      then training.valid_range(e.value, 1, 10000)
      when 'pace_ms_per_km' then training.valid_range(e.value, 60000, 3600000)
      when 'pace_effort'   then e.value in ('"easy"'::jsonb, '"medium"'::jsonb, '"hard"'::jsonb)
      when 'hr_zone'       then training.valid_range(e.value, 1, 5)
      when 'power_w'       then training.valid_range(e.value, 1, 3000)
      when 'cadence_rpm'   then training.valid_range(e.value, 1, 300)
      when 'height_cm'     then training.valid_num(e.value, 1, 300)
      when 'incline_pct'   then training.valid_range(e.value, 0, 50, true)
      when 'unilateral'    then jsonb_typeof(e.value) = 'boolean'
      when 'superset_next' then jsonb_typeof(e.value) = 'boolean'
      when 'notes'         then training.valid_text(e.value, 500)
      when 'video_url'     then training.valid_text(e.value, 300) and training.valid_video_url(e.value #>> '{}')
      when 'tempo' then case when jsonb_typeof(e.value) <> 'array' then false else
        jsonb_array_length(e.value) = 4 and not exists (
          select 1 from jsonb_array_elements(e.value) t
          where not (t = '"X"'::jsonb or training.valid_num(t, 0, 60))) end
      when 'set_list' then case when jsonb_typeof(e.value) <> 'array' then false else
        jsonb_array_length(e.value) between 1 and 30 and not exists (
          select 1 from jsonb_array_elements(e.value) s where not training.valid_set(s)) end
      else false end) end, false);
$$;


-- =============================================================================
-- Borradores
-- =============================================================================

create table if not exists training.workout_drafts (
  workout_id      uuid        primary key references training.workouts (id) on delete cascade,
  tenant_id       uuid        not null references training.coaches (tenant_id) on delete cascade,
  workout_version integer     not null,
  token           uuid        not null default gen_random_uuid(),
  data            jsonb       not null check (
    jsonb_typeof(data) = 'object' and octet_length(data::text) <= 120000
    and data - 'title' - 'objective' - 'discipline_code' - 'difficulty' - 'est_duration_min' - 'coach_notes' - 'content' = '{}'::jsonb
    and coalesce(jsonb_typeof(data -> 'title') = 'string', false)
    and (coalesce(data -> 'est_duration_min', 'null'::jsonb) = 'null'::jsonb or training.valid_num(data -> 'est_duration_min', 1, 600))
    and coalesce(training.valid_workout_content(data -> 'content'), false)),
  updated_at      timestamptz not null default now()
);
comment on column training.workout_drafts.workout_version is 'Versión de la rutina sobre la que se hizo.';
comment on column training.workout_drafts.token is 'Cambia en cada guardado. Evita que dos equipos se pisen.';
create index if not exists workout_drafts_tenant_idx on training.workout_drafts (tenant_id, updated_at desc);

alter table training.workout_drafts enable row level security;
revoke all on training.workout_drafts from public, anon, authenticated, service_role;
grant select on training.workout_drafts to authenticated;

-- Solo su coach. Ni sus atletas, aunque la rutina sea pública.
drop policy if exists workout_drafts_select on training.workout_drafts;
create policy workout_drafts_select on training.workout_drafts
  for select to authenticated
  using (tenant_id in (
    select c.tenant_id from training.coaches c where c.coach_user_id = (select auth.uid())));

-- Sin plan no se edita (igual que las rutinas).
create or replace trigger workout_drafts_require_plan before insert or update on training.workout_drafts
  for each row when (auth.uid() is not null) execute function training.require_plan();


-- =============================================================================
-- RPC del coach
-- =============================================================================

-- La rutina, bloqueada, solo si es suya y no está borrada.
create or replace function training.lock_my_workout(p_workout_id uuid)
returns training.workouts language plpgsql security definer set search_path = '' as $$
declare
  v_row training.workouts;
begin
  select * into v_row from training.workouts where id = p_workout_id for update;
  if not found or v_row.tenant_id is distinct from identity.my_tenant_id() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_row.deleted_at is not null then
    raise exception 'La rutina está borrada' using errcode = '22023';
  end if;
  return v_row;
end;
$$;

-- p_token: el del último guardado de este equipo, o null si no había borrador. Devuelve el nuevo.
-- No crea rutinas ni versiones, así que no cuenta para el límite del plan.
create or replace function training.save_workout_draft(
  p_workout_id uuid, p_workout_version integer, p_token uuid, p_data jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_workout training.workouts := training.lock_my_workout(p_workout_id);
  v_draft   training.workout_drafts;
  v_token   uuid;
begin
  select * into v_draft from training.workout_drafts where workout_id = p_workout_id;
  -- Un reintento de algo que sí se guardó.
  if v_draft.data = p_data and v_draft.workout_version = v_workout.version and p_workout_version = v_workout.version then
    return v_draft.token;
  end if;
  if p_workout_version is distinct from v_workout.version or p_token is distinct from v_draft.token then
    raise exception 'La rutina cambió en otro dispositivo' using errcode = 'PT409';
  end if;
  insert into training.workout_drafts as d (workout_id, tenant_id, workout_version, data)
  values (p_workout_id, v_workout.tenant_id, v_workout.version, p_data)
  on conflict (workout_id) do update set
    workout_version = excluded.workout_version, data = excluded.data, token = excluded.token, updated_at = now()
  returning d.token into v_token;
  return v_token;
end;
$$;

-- "Listo": el borrador pasa a la rutina con las mismas revisiones de siempre y desaparece.
-- Devuelve la versión de la rutina.
create or replace function training.finish_workout_draft(p_workout_id uuid, p_token uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_workout training.workouts := training.lock_my_workout(p_workout_id);
  v_draft   training.workout_drafts;
  v_version integer;
begin
  select * into v_draft from training.workout_drafts where workout_id = p_workout_id;
  if not found or p_token is distinct from v_draft.token or v_draft.workout_version <> v_workout.version then
    raise exception 'La rutina cambió en otro dispositivo' using errcode = 'PT409';
  end if;
  v_version := training.save_workout(
    p_workout_id, v_draft.workout_version, v_draft.data ->> 'title', coalesce(v_draft.data ->> 'objective', ''),
    v_draft.data ->> 'discipline_code', v_draft.data ->> 'difficulty', (v_draft.data ->> 'est_duration_min')::smallint,
    null, coalesce(v_draft.data ->> 'coach_notes', ''), v_draft.data -> 'content');
  delete from training.workout_drafts where workout_id = p_workout_id;
  return v_version;
end;
$$;

-- "Descartar cambios": la rutina queda como estaba. Repetirlo no falla.
create or replace function training.discard_workout_draft(p_workout_id uuid, p_token uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform training.lock_my_workout(p_workout_id);
  delete from training.workout_drafts where workout_id = p_workout_id and token = p_token;
  if not found and exists (select 1 from training.workout_drafts where workout_id = p_workout_id) then
    raise exception 'La rutina cambió en otro dispositivo' using errcode = 'PT409';
  end if;
end;
$$;


-- =============================================================================
-- Limpieza diaria. Misma función de antes con una línea más: los borradores sin tocar en 30 días.
-- =============================================================================

create or replace function training.purge_archived()
returns void language sql security definer set search_path = '' as $$
  delete from training.workout_drafts where updated_at < now() - interval '30 days';
  delete from training.workouts where deleted_at < now() - interval '30 days';
  delete from training.exercises e
  where e.tenant_id is not null and e.archived_at < now() - interval '30 days'
    and not exists (select 1 from training.workouts w where w.exercise_ids @> array[e.id])
    and not exists (select 1 from training.workout_versions h where h.exercise_ids @> array[e.id]);
  delete from training.workout_formats f
  where f.tenant_id is not null and f.archived_at < now() - interval '30 days'
    and not exists (select 1 from training.workouts w where w.format_ids @> array[f.id])
    and not exists (select 1 from training.workout_versions h where h.format_ids @> array[f.id]);
$$;


revoke all on function
  training.lock_my_workout(uuid), training.save_workout_draft(uuid, integer, uuid, jsonb),
  training.finish_workout_draft(uuid, uuid), training.discard_workout_draft(uuid, uuid)
from public, anon, authenticated, service_role;
grant execute on function
  training.save_workout_draft(uuid, integer, uuid, jsonb),
  training.finish_workout_draft(uuid, uuid), training.discard_workout_draft(uuid, uuid)
to authenticated;
