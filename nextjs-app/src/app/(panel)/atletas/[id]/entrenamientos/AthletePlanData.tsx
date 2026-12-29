import type { Discipline } from '@/packages/constants/disciplines'
import { panelContext } from '@/packages/supabase/server'
import { supaReadAssignments, supaReadAthlete } from '@/packages/supabase/services/apiDelivery'
import { supaReadWorkouts } from '@/packages/supabase/services/apiWorkouts'
import { LoadError } from '@/packages/ui/LoadError'
import { addDays, isDay, weekOf } from '@/packages/utils/dates'
import { AthletePlanClient } from './AthletePlanClient'

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

export const AthletePlanData = async ({ params, searchParams }: Props) => {
  const [{ id }, { desde, agregar }, { db, tenantId, today, units }] = await Promise.all([params, searchParams, panelContext()])
  const from = weekOf(isDay(desde) ? desde : addDays(today, -7), units.weekStart)
  const [athlete, assignments, workouts] = await Promise.all([
    supaReadAthlete(db, tenantId, id, today),
    // Un año hacia adelante: el resumen avisa hasta cuándo tiene rutinas y qué días ya están ocupados.
    supaReadAssignments(db, tenantId, from, addDays(today, 366), id),
    supaReadWorkouts(db, tenantId),
  ])
  if (athlete.error || assignments.error || workouts.error) return <LoadError />
  if (!athlete.data) return null
  const to = addDays(from, 34)
  return (
    <AthletePlanClient key={`${from}-${agregar}`} isAdding={agregar === '1'} canEdit={athlete.data.status === 'active'} initial={{
      from, days: 35, today, athletes: [{ id, name: athlete.data.name }],
      workouts: workouts.data.filter((w) => !w.deleted && !w.isEmpty).map(({ id: key, title, minutes, discipline }) => ({ id: key, title, minutes, discipline: discipline as Discipline })),
      assignments: assignments.data.filter((a) => a.date <= to), busy: assignments.data.filter((a) => a.date >= today).map((a) => a.date),
    }} />
  )
}
