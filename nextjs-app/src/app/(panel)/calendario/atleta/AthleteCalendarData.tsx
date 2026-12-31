import { panelContext } from '@/packages/supabase/server'
import { supaReadAssignments } from '@/packages/supabase/services/apiDelivery'
import { supaReadEnrollments, supaReadPaused, supaReadProgramPlans } from '@/packages/supabase/services/apiEnrollments'
import { supaReadActiveAthletes } from '@/packages/supabase/services/apiRoster'
import { supaReadWorkouts } from '@/packages/supabase/services/apiWorkouts'
import { LoadError } from '@/packages/ui/LoadError'
import { addDays, isDay, weekOf } from '@/packages/utils/dates'
import { AthleteCalendarClient } from './AthleteCalendarClient'
import { NoAthletes } from './components/NoAthletes'

export const AthleteCalendarData = async ({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) => {
  const [{ atleta, desde }, { db, tenantId, today, units }] = await Promise.all([searchParams, panelContext()])
  const from = weekOf(isDay(desde) ? desde : addDays(today, -7), units.weekStart)
  const athletes = await supaReadActiveAthletes(db)
  if (athletes.error) return <LoadError />
  const athlete = athletes.data.find((a) => a.id === atleta) ?? athletes.data[0]
  if (!athlete) return <NoAthletes />
  const [assignments, workouts, enrollments, programs, paused] = await Promise.all([
    // Hasta un año: recorrer y pausar dicen antes cuántas se mueven y qué días se cargan.
    supaReadAssignments(db, tenantId, from < today ? from : today, addDays(today, 366), athlete.id),
    supaReadWorkouts(db, tenantId), supaReadEnrollments(db, tenantId, today), supaReadProgramPlans(db, tenantId),
    supaReadPaused(db, addDays(today, -200), addDays(today, 200)),
  ])
  if (assignments.error || workouts.error || enrollments.error || programs.error || paused.error) return <LoadError />
  return (
    <AthleteCalendarClient key={`${athlete.id}-${from}`} people={athletes.data} programs={{ today, athletes: [athlete], programs: programs.data, enrollments: enrollments.data.filter((e) => e.athleteId === athlete.id) }} calendar={{
      from, days: 35, today, athletes: [athlete], assignments: assignments.data, paused: paused.data.filter((p) => p.athleteId === athlete.id),
      workouts: workouts.data.filter((w) => !w.deleted && !w.isEmpty).map(({ id, title, minutes, discipline }) => ({ id, title, minutes, discipline })),
      busy: assignments.data.filter((a) => a.date >= today).map((a) => a.date),
    }} />
  )
}
