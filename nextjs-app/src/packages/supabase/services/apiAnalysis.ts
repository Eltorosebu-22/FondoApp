import type { AnalysisInterface } from '@/packages/types/AnalysisInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'
import { supaReadDisciplines } from './apiCatalog'
import { supaReadActiveAthletes } from './apiRoster'

export type AnalysisView = AnalysisInterface & { names: Record<string, string> }
export const supaReadAnalysis = async (db: Db, tenantId: string, weeks: 4 | 12): Promise<Result<AnalysisView>> => {
  const [analysis, people, types] = await Promise.all([run(db.schema('delivery').rpc('get_analysis', { p_weeks: weeks })), supaReadActiveAthletes(db), supaReadDisciplines(db, tenantId)])
  if (analysis.error) return analysis
  if (people.error) return people
  if (types.error) return types
  const data = analysis.data as unknown as AnalysisInterface
  const typeName = new Map(types.data.map((d) => [d.code, d.name]))
  return { data: { ...data, disciplines: data.disciplines.map((d) => ({ ...d, name: typeName.get(d.code) })), names: Object.fromEntries(people.data.map((p) => [p.id, p.name])) }, error: null }
}
