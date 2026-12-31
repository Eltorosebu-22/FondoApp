-- Las rutinas de una pausa sin fecha, para que el coach las vea en gris y no se le olvide reanudar (ADR-079).
--
-- Solo lee. En la base siguen fuera del calendario: no cuentan como faltas ni las ve el atleta.
-- Repetible: se puede correr más de una vez.

create or replace function delivery.list_paused_workouts(p_from date, p_to date)
returns table (id uuid, athlete_user_id uuid, enrollment_id uuid, workout_id uuid, title text, scheduled_date date, est_duration_min smallint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tenant uuid := identity.my_tenant_id();
begin
  if v_tenant is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to - p_from not between 0 and 400 then
    raise exception 'Fechas inválidas' using errcode = '22023';
  end if;
  return query
    select a.id, a.athlete_user_id, e.id, a.workout_id, a.title, a.scheduled_date, a.est_duration_min
    from delivery.program_enrollments e
    join delivery.athlete_access x on x.tenant_id = e.tenant_id and x.athlete_user_id = e.athlete_user_id and x.status <> 'ended'
    join delivery.assignments a on a.tenant_id = e.tenant_id and a.athlete_user_id = e.athlete_user_id
      and a.status = 'cancelled' and a.cancel_request_id = e.pause_request_id
      and (a.enrollment_id = e.id or a.enrollment_id is null)
    where e.tenant_id = v_tenant and e.status = 'active' and e.paused_from is not null and e.paused_until is null
      and a.scheduled_date between p_from and p_to
    order by a.scheduled_date, a.created_at limit 3000;
end;
$$;
revoke all on function delivery.list_paused_workouts(date, date) from public, anon, authenticated, service_role;
grant execute on function delivery.list_paused_workouts(date, date) to authenticated;
