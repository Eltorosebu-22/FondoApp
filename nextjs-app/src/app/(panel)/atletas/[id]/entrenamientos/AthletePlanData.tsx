import { panelContext } from '@/packages/supabase/server'
import { supaReadAssignments, supaReadAthlete } from '@/packages/supabase/services/apiDelivery'
import { supaReadEnrollments, supaReadProgramPlans } from '@/packages/supabase/services/apiEnrollments'
import { supaReadWorkouts } from '@/packages/supabase/services/apiWorkouts'
import { LoadError } from '@/packages/ui/LoadError'
import { addDays, isDay, weekOf } from '@/packages/utils/dates'
import { AthletePrograms } from './AthletePrograms'
import { AthletePlanClient } from './AthletePlanClient'

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

export const AthletePlanData = async ({ params, searchParams }: Props) => {
  const [{ id }, { desde, agregar }, { db, tenantId, today, units }] = await Promise.all([params, searchParams, panelContext()])
  const from = weekOf(isDay(desde) ? desde : addDays(today, -7), units.weekStart)
  const [athlete, assignments, workouts, enrollments, programs] = await Promise.all([
    supaReadAthlete(db, tenantId, id, today),
    // Un año hacia adelante: el resumen avisa hasta cuándo tiene rutinas y qué días ya están ocupados.
    supaReadAssignments(db, tenantId, from, addDays(today, 366), id),
    supaReadWorkouts(db, tenantId),
    supaReadEnrollments(db, tenantId, today, { athleteId: id }),
    supaReadProgramPlans(db, tenantId),
  ])
  if (athlete.error || assignments.error || workouts.error || enrollments.error || programs.error) return <LoadError />
  if (!athlete.data) return null
  const to = addDays(from, 34)
  const canEdit = athlete.data.status === 'active'
  return (
    <div className="flex flex-col gap-6">
      <AthletePrograms canEdit={canEdit} initial={{ today, athletes: [{ id, name: athlete.data.name }], programs: programs.data, enrollments: enrollments.data }} />
      <AthletePlanClient key={`${from}-${agregar}`} isAdding={agregar === '1'} canEdit={canEdit} initial={{
        from, days: 35, today, athletes: [{ id, name: athlete.data.name }],
        workouts: workouts.data.filter((w) => !w.deleted && !w.isEmpty).map(({ id: key, title, minutes, discipline }) => ({ id: key, title, minutes, discipline })),
        assignments: assignments.data.filter((a) => a.date <= to), busy: assignments.data.filter((a) => a.date >= today).map((a) => a.date),
      }} />
    </div>
  )
}
