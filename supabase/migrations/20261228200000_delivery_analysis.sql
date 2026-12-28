-- =============================================================================
-- Migración 8: delivery, parte 3 (análisis del coach)
--
-- Idempotente. Los números se cuentan al momento desde `assignments` y `workout_logs`:
-- sin tabla de totales ni eventos, así que siempre coinciden con los datos (ADR-050).
-- =============================================================================

-- Cuándo avisa "Necesita atención". Sin fila valen los valores iniciales; null = apagado.
create table if not exists delivery.attention_settings (
  tenant_id         uuid        primary key references delivery.coaches (tenant_id) on delete cascade,
  missed_in_row     smallint    default 2 check (missed_in_row between 1 and 10),
  idle_days         smallint    default 7 check (idle_days between 2 and 60),
  warn_no_workouts  boolean     not null default true,
  high_effort       smallint    default 9 check (high_effort between 5 and 10),
  high_effort_times smallint    not null default 2 check (high_effort_times between 1 and 10),
  updated_at        timestamptz not null default now()
);
alter table delivery.attention_settings enable row level security;
revoke all on delivery.attention_settings from public, anon, authenticated, service_role;
grant select on delivery.attention_settings to authenticated;

drop policy if exists attention_settings_select on delivery.attention_settings;
create policy attention_settings_select on delivery.attention_settings
  for select to authenticated using (tenant_id in (
    select c.tenant_id from delivery.coaches c where c.coach_user_id = (select auth.uid())));

-- Reemplaza los cinco valores.
create or replace function delivery.update_attention_settings(
  p_missed_in_row smallint, p_idle_days smallint, p_warn_no_workouts boolean,
  p_high_effort smallint, p_high_effort_times smallint
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  insert into delivery.attention_settings as s (tenant_id, missed_in_row, idle_days, warn_no_workouts, high_effort, high_effort_times)
  values (v_tenant, p_missed_in_row, p_idle_days, p_warn_no_workouts, p_high_effort, p_high_effort_times)
  on conflict (tenant_id) do update set
    missed_in_row = excluded.missed_in_row, idle_days = excluded.idle_days,
    warn_no_workouts = excluded.warn_no_workouts, high_effort = excluded.high_effort,
    high_effort_times = excluded.high_effort_times, updated_at = now();
exception when check_violation or not_null_violation then
  raise exception 'Límites inválidos' using errcode = '22023';
end;
$$;

-- Todo el análisis de un coach en una llamada. Corre con los permisos de quien la llama
-- (RLS), y solo cuenta a sus atletas activos de hoy.
--   * Semanas cerradas de lunes a domingo, en la zona horaria del coach.
--   * Una rutina hecha otro día cuenta en la semana en que estaba asignada.
--   * `attention` es al día de hoy, no del periodo.
create or replace function delivery.get_analysis(p_weeks integer default 4)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  v_tenant uuid;
  v_tz     text;
  v_today  date;
  v_to     date;   -- lunes de esta semana: el periodo termina el domingo anterior
  v_from   date;
  v_set    delivery.attention_settings;
begin
  select c.tenant_id into v_tenant from delivery.coaches c where c.coach_user_id = (select auth.uid());
  if v_tenant is null or not identity.is_active_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_weeks is null or p_weeks not in (4, 12) then
    raise exception 'El periodo es de 4 o 12 semanas' using errcode = '22023';
  end if;
  select o.timezone into v_tz from coaching.organizations o where o.id = v_tenant;
  v_today := (now() at time zone coalesce(v_tz, 'America/Mexico_City'))::date;
  v_to := date_trunc('week', v_today::timestamp)::date;
  v_from := v_to - 7 * p_weeks;

  select * into v_set from delivery.attention_settings s where s.tenant_id = v_tenant;
  if not found then
    v_set.missed_in_row := 2; v_set.idle_days := 7; v_set.warn_no_workouts := true;
    v_set.high_effort := 9; v_set.high_effort_times := 2;
  end if;

  return (
    with people as materialized (
      select a.athlete_user_id as id from delivery.athlete_access a
      where a.tenant_id = v_tenant and a.status = 'active'
    ), rows as materialized (
      select a.athlete_user_id, a.workout_id, a.title, a.is_custom, a.discipline_code, a.est_duration_min,
        a.scheduled_date, a.status = 'completed' as done, l.rpe, l.duration_s
      from delivery.assignments a
      join people p on p.id = a.athlete_user_id
      left join delivery.workout_logs l on l.assignment_id = a.id
      where a.tenant_id = v_tenant and a.status <> 'cancelled'
        and a.scheduled_date >= v_from and a.scheduled_date < v_to
    ), attention as (
      select p.id, last_log.day as last_done, jsonb_path_query_array(jsonb_build_array(
        case when missed.n >= v_set.missed_in_row then jsonb_build_object('type', 'missed', 'count', missed.n) end,
        case when v_today - coalesce(last_log.day, first_one.day) >= v_set.idle_days
          then jsonb_build_object('type', 'idle', 'days', v_today - coalesce(last_log.day, first_one.day)) end,
        case when v_set.warn_no_workouts and not exists (
            select 1 from delivery.assignments a where a.tenant_id = v_tenant and a.athlete_user_id = p.id
              and a.status <> 'cancelled' and a.scheduled_date between v_to and v_to + 6)
          then jsonb_build_object('type', 'no_workouts') end,
        case when effort.n = v_set.high_effort_times and effort.lowest >= v_set.high_effort
          then jsonb_build_object('type', 'high_effort', 'effort', effort.lowest, 'times', effort.n) end
      ), '$[*] ? (@ != null)') as reasons
      from people p
      -- Último entrenamiento con este coach.
      left join lateral (
        select (l.completed_at at time zone coalesce(v_tz, 'America/Mexico_City'))::date as day
        from delivery.workout_logs l where l.tenant_id = v_tenant and l.athlete_user_id = p.id and l.shared
        order by l.completed_at desc limit 1) last_log on true
      -- Si nunca ha entrenado, se cuenta desde su primera rutina.
      left join lateral (
        select a.scheduled_date as day from delivery.assignments a
        where a.tenant_id = v_tenant and a.athlete_user_id = p.id and a.status <> 'cancelled' and a.scheduled_date < v_today
        order by a.scheduled_date limit 1) first_one on true
      -- Seguidas sin hacer, desde la última que hizo. Hoy todavía no cuenta.
      left join lateral (
        select count(*)::integer as n from delivery.assignments a
        where a.tenant_id = v_tenant and a.athlete_user_id = p.id and a.status in ('scheduled', 'in_progress')
          and a.scheduled_date < v_today and a.scheduled_date > coalesce((
            select max(b.scheduled_date) from delivery.assignments b
            where b.tenant_id = v_tenant and b.athlete_user_id = p.id and b.status = 'completed'), '-infinity')) missed on true
      left join lateral (
        select count(*)::integer as n, min(x.rpe) as lowest from (
          select l.rpe from delivery.workout_logs l
          where l.tenant_id = v_tenant and l.athlete_user_id = p.id and l.shared and l.rpe is not null
          order by l.completed_at desc limit v_set.high_effort_times) x) effort on true
    )
    select jsonb_build_object(
      'from', v_from, 'to', v_to - 1, 'today', v_today,
      'assigned', (select count(*) from rows),
      'completed', (select count(*) from rows where done),
      'effort', (select round(avg(rpe), 1) from rows),
      -- Solo con 4 semanas: contra las 4 anteriores.
      'previous', case when p_weeks = 4 then (
        select jsonb_build_object('assigned', count(*), 'completed', count(*) filter (where a.status = 'completed'))
        from delivery.assignments a join people p on p.id = a.athlete_user_id
        where a.tenant_id = v_tenant and a.status <> 'cancelled'
          and a.scheduled_date >= v_from - 28 and a.scheduled_date < v_from) end,
      'weeks', (select jsonb_agg(jsonb_build_object('start', w.start, 'assigned', w.assigned, 'completed', w.completed) order by w.start)
        from (select v_from + 7 * g as start, count(r.scheduled_date) as assigned, count(*) filter (where r.done) as completed
              from generate_series(0, p_weeks - 1) g
              left join rows r on r.scheduled_date >= v_from + 7 * g and r.scheduled_date < v_from + 7 * g + 7
              group by g) w),
      'disciplines', (select coalesce(jsonb_agg(jsonb_build_object('code', d.code, 'completed', d.n) order by d.n desc, d.code), '[]'::jsonb)
        from (select discipline_code as code, count(*) as n from rows where done group by 1) d),
      'athletes', (select coalesce(jsonb_agg(jsonb_build_object('athlete_user_id', t.id, 'assigned', coalesce(s.assigned, 0),
          'completed', coalesce(s.completed, 0), 'effort', s.effort, 'last_done', t.last_done, 'attention', t.reasons) order by t.id), '[]'::jsonb)
        from attention t left join (select athlete_user_id, count(*) as assigned, count(*) filter (where done) as completed,
          round(avg(rpe), 1) as effort from rows group by 1) s on s.athlete_user_id = t.id),
      'workouts', (select coalesce(jsonb_agg(jsonb_build_object('workout_id', w.workout_id, 'title', w.title, 'assigned', w.assigned,
          'completed', w.completed, 'effort', w.effort, 'planned_min', w.planned, 'actual_min', w.actual) order by w.completed desc, w.title), '[]'::jsonb)
        from (select workout_id, (array_agg(title order by is_custom, scheduled_date desc))[1] as title, count(*) as assigned,
            count(*) filter (where done) as completed, round(avg(rpe), 1) as effort,
            round(avg(est_duration_min)) as planned, round(avg(duration_s) / 60) as actual
          from rows group by 1) w)));
end;
$$;

revoke all on function delivery.update_attention_settings(smallint, smallint, boolean, smallint, smallint),
  delivery.get_analysis(integer)
from public, anon, authenticated, service_role;
grant execute on function delivery.update_attention_settings(smallint, smallint, boolean, smallint, smallint),
  delivery.get_analysis(integer)
to authenticated;
