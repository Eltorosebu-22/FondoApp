import type { Discipline } from '@/packages/constants/disciplines'
import { panelContext } from '@/packages/supabase/server'
import { supaReadAssignments } from '@/packages/supabase/services/apiDelivery'
import { supaReadActiveAthletes } from '@/packages/supabase/services/apiRoster'
import { supaReadWorkouts } from '@/packages/supabase/services/apiWorkouts'
import { LoadError } from '@/packages/ui/LoadError'
import { addDays, isDay, weekOf } from '@/packages/utils/dates'
import { CalendarClient } from './CalendarClient'

export const CalendarData = async ({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) => {
  const [{ semana, rutina }, { db, tenantId, today, units }] = await Promise.all([searchParams, panelContext()])
  const from = weekOf(isDay(semana) ? semana : today, units.weekStart)
  const [athletes, assignments, workouts] = await Promise.all([supaReadActiveAthletes(db), supaReadAssignments(db, tenantId, from, addDays(from, 6)), supaReadWorkouts(db, tenantId)])
  if (athletes.error || assignments.error || workouts.error) return <LoadError />
  return (
    <CalendarClient key={from} picked={typeof rutina === 'string' ? rutina : null} initial={{
      from, days: 7, today, athletes: athletes.data, assignments: assignments.data, busy: [],
      workouts: workouts.data.filter((w) => !w.deleted && !w.isEmpty).map(({ id, title, minutes, discipline }) => ({ id, title, minutes, discipline: discipline as Discipline })),
    }} />
  )
}
