import { panelContext } from '@/packages/supabase/server'
import { supaReadLogs } from '@/packages/supabase/services/apiDelivery'
import { LoadError } from '@/packages/ui/LoadError'
import { ResultsView } from './ResultsView'

export const ResultsData = async ({ params }: { params: Promise<{ id: string }> }) => {
  const [{ id }, { db, tenantId, timezone, today, units }] = await Promise.all([params, panelContext()])
  const { data } = await supaReadLogs(db, tenantId, id, timezone, 40)
  return data ? <ResultsView logs={data} today={today} units={units} /> : <LoadError />
}
