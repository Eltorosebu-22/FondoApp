import type { AnalysisInterface } from '@/packages/types/AnalysisInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'
import { supaReadActiveAthletes } from './apiRoster'

export type AnalysisView = AnalysisInterface & { names: Record<string, string> }
export const supaReadAnalysis = async (db: Db, weeks: 4 | 12): Promise<Result<AnalysisView>> => {
  const [analysis, people] = await Promise.all([run(db.schema('delivery').rpc('get_analysis', { p_weeks: weeks })), supaReadActiveAthletes(db)])
  if (analysis.error) return analysis
  if (people.error) return people
  return { data: { ...(analysis.data as unknown as AnalysisInterface), names: Object.fromEntries(people.data.map((p) => [p.id, p.name])) }, error: null }
}
