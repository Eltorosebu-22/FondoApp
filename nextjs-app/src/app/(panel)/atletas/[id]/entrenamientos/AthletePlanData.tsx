import { panelContext } from '@/packages/supabase/server'
import { supaReadAssignments, supaReadAthlete, supaReadWeek } from '@/packages/supabase/services/apiDelivery'
import { supaReadEnrollments, supaReadPaused, supaReadProgramPlans } from '@/packages/supabase/services/apiEnrollments'
import { supaReadWorkouts } from '@/packages/supabase/services/apiWorkouts'
import { LoadError } from '@/packages/ui/LoadError'
import { addDays, isDay, weekOf } from '@/packages/utils/dates'
import { AthletePrograms } from './AthletePrograms'
import { AthleteMonth } from '@/packages/components/calendar/AthleteMonth'
import { ViewSwitch } from './ViewSwitch'
import { WeekView } from './WeekView'

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

export const AthletePlanData = async ({ params, searchParams }: Props) => {
  const [{ id }, { desde, agregar, ver }, { db, tenantId, today, units }] = await Promise.all([params, searchParams, panelContext()])
  const base = `/atletas/${id}/entrenamientos`
  if (ver === 'semana' && agregar !== '1') {
    const start = weekOf(isDay(desde) ? desde : today, units.weekStart)
    const [person, week] = await Promise.all([supaReadAthlete(db, tenantId, id, today), supaReadWeek(db, tenantId, id, start)])
    if (person.error || week.error) return <LoadError />
    return person.data && <WeekView key={start} base={base} week={{ from: start, today, workouts: week.data }} weight={units.weight} />
  }
  const from = weekOf(isDay(desde) ? desde : addDays(today, -7), units.weekStart)
  const [athlete, assignments, workouts, enrollments, programs, paused] = await Promise.all([
    supaReadAthlete(db, tenantId, id, today),
    // Un año hacia adelante: el resumen avisa hasta cuándo tiene rutinas y qué días ya están ocupados.
    supaReadAssignments(db, tenantId, from, addDays(today, 366), id),
    supaReadWorkouts(db, tenantId),
    supaReadEnrollments(db, tenantId, today, { athleteId: id }),
    supaReadProgramPlans(db, tenantId),
    supaReadPaused(db, from, addDays(from, 34)),
  ])
  if (athlete.error || assignments.error || workouts.error || enrollments.error || programs.error || paused.error) return <LoadError />
  if (!athlete.data) return null
  const to = addDays(from, 34)
  const canEdit = athlete.data.status === 'active'
  return (
    <div className="flex flex-col gap-6">
      {/* El calendario empieza una semana antes: «Por semana» abre la de hoy si está a la vista. */}
      <ViewSwitch base={base} from={from <= today && today <= to ? today : from} view="calendar" />
      <AthletePrograms canEdit={canEdit} initial={{ today, athletes: [{ id, name: athlete.data.name }], programs: programs.data, enrollments: enrollments.data }} />
      <AthleteMonth key={`${from}-${agregar}`} base={`${base}?`} programs={enrollments.data} isAdding={agregar === '1'} canEdit={canEdit} initial={{
        from, days: 35, today, athletes: [{ id, name: athlete.data.name }],
        workouts: workouts.data.filter((w) => !w.deleted && !w.isEmpty).map(({ id: key, title, minutes, discipline }) => ({ id: key, title, minutes, discipline })),
        paused: paused.data.filter((p) => p.athleteId === id), assignments: assignments.data.filter((a) => a.date <= to), busy: assignments.data.filter((a) => a.date >= today).map((a) => a.date),
      }} />
    </div>
  )
}
