-- En qué se lee el ritmo exacto, y lo último que hizo un atleta en cada ejercicio (ADR-072 y ADR-076).
--
-- Sin tablas nuevas. Repetible: se puede correr más de una vez.

-- =============================================================================
-- Ritmo exacto por km, por 500 m o por milla. Siempre se guarda en ms por km;
-- `pace_unit` solo dice cómo mostrarlo. Sin él, es por km.
-- Misma función de antes con dos líneas más: pace_unit.
-- =============================================================================

create or replace function training.valid_item(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(v) <> 'object' then false else
    training.valid_key(v -> 'key')
    and coalesce(v ->> 'type' in ('exercise', 'cardio', 'interval', 'station', 'transition'), false)
    and (v ->> 'type' <> 'exercise' or v ? 'exercise_id')
    and not (v ? 'pace_effort' and v ? 'pace_ms_per_km')
    and (not v ? 'pace_unit' or v ? 'pace_ms_per_km')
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
      when 'pace_unit'     then e.value in ('"500m"'::jsonb, '"mi"'::jsonb)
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
-- Lo último que hizo
-- =============================================================================

-- Por ejercicio, sus 3 últimas veces con sus series. Una vez sin series es que lo hizo sin anotar.
-- Corre con los permisos de quien llama: las policies de `workout_logs` y `set_results` siguen
-- mandando, y además solo cuenta lo que hizo con este coach.
create or replace function delivery.get_last_results(p_athlete_user_id uuid, p_exercise_ids uuid[])
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  v_tenant uuid;
begin
  select c.tenant_id into v_tenant from delivery.coaches c where c.coach_user_id = (select auth.uid());
  if v_tenant is null or not identity.is_active_user() or not exists (
      select 1 from delivery.athlete_access a
      where a.tenant_id = v_tenant and a.athlete_user_id = p_athlete_user_id and a.status <> 'ended') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_exercise_ids is null or cardinality(p_exercise_ids) > 800 then
    raise exception 'Demasiados ejercicios' using errcode = '22023';
  end if;

  return coalesce((
    with done as (
      select distinct l.id, l.completed_at, (i ->> 'exercise_id')::uuid as exercise_id
      from delivery.workout_logs l cross join lateral jsonb_array_elements(l.items) i
      where l.tenant_id = v_tenant and l.athlete_user_id = p_athlete_user_id and l.shared
        and (i ->> 'exercise_id')::uuid = any (p_exercise_ids)
    ), latest as (
      select d.*, row_number() over (partition by d.exercise_id order by d.completed_at desc, d.id) as n from done d
    )
    select jsonb_agg(jsonb_build_object('exercise_id', t.exercise_id, 'completed_at', t.completed_at,
        'sets', coalesce((
          select jsonb_agg(jsonb_build_object('item_key', s.item_key, 'set_no', s.set_no, 'segment_no', s.segment_no,
              'reps', s.reps, 'load_g', s.load_g, 'weight_mode', s.weight_mode, 'load_level', s.load_level,
              'distance_m', s.distance_m, 'duration_ms', s.duration_ms, 'calories', s.calories)
            order by s.item_key, s.set_no, s.segment_no)
          from delivery.set_results s where s.log_id = t.id and s.exercise_id = t.exercise_id), '[]'::jsonb))
      order by t.exercise_id, t.n)
    from latest t where t.n <= 3), '[]'::jsonb);
end;
$$;

revoke all on function delivery.get_last_results(uuid, uuid[]) from public, anon, authenticated, service_role;
grant execute on function delivery.get_last_results(uuid, uuid[]) to authenticated;
