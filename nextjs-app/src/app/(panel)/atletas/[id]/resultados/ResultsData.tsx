import { panelContext } from '@/packages/supabase/server'
import { supaReadLogs } from '@/packages/supabase/services/apiDelivery'
import { supaReadActiveAthletes } from '@/packages/supabase/services/apiRoster'
import { supaReadTechniqueNotes } from '@/packages/supabase/services/apiTechnique'
import { LoadError } from '@/packages/ui/LoadError'
import { ResultsView } from './ResultsView'

export const ResultsData = async ({ params }: { params: Promise<{ id: string }> }) => {
  const [{ id }, { db, tenantId, timezone, today, units }] = await Promise.all([params, panelContext()])
  const [logs, notes, active] = await Promise.all([supaReadLogs(db, tenantId, id, timezone, 40), supaReadTechniqueNotes(db, tenantId, id, timezone), supaReadActiveAthletes(db)])
  if (logs.error || notes.error || active.error) return <LoadError />
  const athlete = active.data.find((a) => a.id === id)
  return <ResultsView logs={logs.data} technique={{ athleteId: id, notes: notes.data }} activeName={athlete?.name ?? null} today={today} units={units} />
}
