import { panelContext } from '@/packages/supabase/server'
import { supaReadAssignments, supaReadLogs, supaReadMaxes } from '@/packages/supabase/services/apiDelivery'
import { LoadError } from '@/packages/ui/LoadError'
import { addDays, mondayOf } from '@/packages/utils/dates'
import { SummaryView } from './SummaryView'

export const SummaryData = async ({ params }: { params: Promise<{ id: string }> }) => {
  const [{ id }, { db, tenantId, timezone, today, units }] = await Promise.all([params, panelContext()])
  const from = addDays(mondayOf(today), -28)
  const [assignments, logs, maxes] = await Promise.all([
    supaReadAssignments(db, tenantId, from, addDays(today, 366), id), supaReadLogs(db, tenantId, id, timezone, 20), supaReadMaxes(db, id, timezone),
  ])
  if (assignments.error || logs.error) return <LoadError />
  return <SummaryView athleteId={id} today={today} from={from} units={units} assignments={assignments.data} logs={logs.data} maxes={maxes.data ?? []} />
}
