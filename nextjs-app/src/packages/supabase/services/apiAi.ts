import type { AiDraftInterface, AiUsageInterface } from '@/packages/types/AiDraftInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

export const supaReadAiUsage = async (db: Db): Promise<Result<AiUsageInterface | null>> => {
  const { data, error } = await run(db.schema('training').rpc('get_ai_usage'))
  return error ? { data: null, error } : { data: data as unknown as AiUsageInterface | null, error: null } as Result<AiUsageInterface | null>
}

// Edge Function: es la única que habla con la IA.
export const supaDraftWorkout = async (db: Db, requestId: string, text: string, weightUnit: 'kg' | 'lb'): Promise<Result<AiDraftInterface>> => {
  try {
    const { data, error } = await db.functions.invoke('ai-workout-draft', { body: { request_id: requestId, text, weight_unit: weightUnit } })
    if (!error) return { data: (data as { draft: AiDraftInterface }).draft, error: null }
    const response = (error as { context?: Response }).context
    const answer = response instanceof Response ? ((await response.json().catch(() => null)) as { error?: string; message?: string } | null) : null
    return { data: null, error: { code: answer?.error ?? 'network', message: answer?.message ?? '' } }
  } catch {
    return { data: null, error: { code: 'network', message: '' } }
  }
}
