import type { Discipline } from '@/packages/constants/disciplines'
import { panelContext } from '@/packages/supabase/server'
import { supaReadAssignments, supaReadLogs, supaReadMaxes } from '@/packages/supabase/services/apiDelivery'
import { supaReadWorkouts } from '@/packages/supabase/services/apiWorkouts'
import { LoadError } from '@/packages/ui/LoadError'
import { addDays, mondayOf } from '@/packages/utils/dates'
import { SummaryView } from './SummaryView'

export const SummaryData = async ({ params }: { params: Promise<{ id: string }> }) => {
  const [{ id }, { db, tenantId, timezone, today, units }] = await Promise.all([params, panelContext()])
  const from = addDays(mondayOf(today), -28)
  const [assignments, logs, maxes, workouts] = await Promise.all([
    supaReadAssignments(db, tenantId, from, addDays(today, 366), id), supaReadLogs(db, tenantId, id, timezone, 20), supaReadMaxes(db, id, timezone), supaReadWorkouts(db, tenantId),
  ])
  if (assignments.error || logs.error) return <LoadError />
  return <SummaryView athleteId={id} today={today} from={from} units={units} assignments={assignments.data} logs={logs.data} maxes={maxes.data ?? []} disciplines={Object.fromEntries((workouts.data ?? []).map((w) => [w.id, w.discipline as Discipline]))} />
}
