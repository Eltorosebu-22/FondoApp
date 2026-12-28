import { panelContext } from '@/packages/supabase/server'
import { supaReadAthlete, supaReadLogs, supaReadMaxes } from '@/packages/supabase/services/apiDelivery'
import { supaReadCatalog } from '@/packages/supabase/services/apiCatalog'
import { LoadError } from '@/packages/ui/LoadError'
import { addDays } from '@/packages/utils/dates'
import { ProgressClient } from './ProgressClient'

export const ProgressData = async ({ params }: { params: Promise<{ id: string }> }) => {
  const [{ id }, { db, tenantId, timezone, today, units }] = await Promise.all([params, panelContext()])
  const [athlete, maxes, logs, catalog] = await Promise.all([supaReadAthlete(db, tenantId, id, today), supaReadMaxes(db, id, timezone), supaReadLogs(db, tenantId, id, timezone, 100), supaReadCatalog(db, tenantId)])
  if (athlete.error || maxes.error || logs.error || catalog.error) return <LoadError />
  if (!athlete.data) return null
  const zones: Record<string, number> = {}
  for (const log of logs.data) if (log.day > addDays(today, -28)) for (const [zone, sets] of Object.entries(log.regionSets)) zones[zone] = (zones[zone] ?? 0) + sets
  return <ProgressClient initial={{ athleteId: id, canEdit: athlete.data.status === 'active', maxes: maxes.data, zones, exercises: catalog.data.exercises.filter((e) => !e.archived).map(({ id: key, name }) => ({ id: key, name })) }} units={units} />
}
