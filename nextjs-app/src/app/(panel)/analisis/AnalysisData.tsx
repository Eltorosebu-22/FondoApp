import { panelContext } from '@/packages/supabase/server'
import { supaReadAnalysis } from '@/packages/supabase/services/apiAnalysis'
import { LoadError } from '@/packages/ui/LoadError'
import { AnalysisView } from './AnalysisView'

export const AnalysisData = async ({ range }: { range: Promise<string | string[] | undefined> }) => {
  const [asked, { db, tenantId }] = await Promise.all([range, panelContext()])
  const weeks = asked === '12' ? 12 : 4
  const { data } = await supaReadAnalysis(db, tenantId, weeks)
  return data ? <AnalysisView data={data} weeks={weeks} /> : <LoadError />
}
