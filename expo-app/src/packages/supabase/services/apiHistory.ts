import type { DoneLogInterface, HistoryInterface } from '@/packages/types/HistoryInterface'
import type { AssignmentInterface } from '@/packages/types/PlanInterface'
import type { SetValues } from '@/packages/types/TrainingInterface'
import { run, type Result } from '@/packages/utils/result'
import { db } from '../client'
import { toAssignment, WORKOUT_COLUMNS } from './apiPlan'

const VALUES = ['reps', 'duration_ms', 'distance_m', 'calories', 'load_g', 'weight_mode', 'load_level', 'rir'] as const

// Se filtra por persona porque quien también es coach podría leer lo de sus atletas.
export const supaReadHistory = async (userId: string, limit: number, since: string): Promise<Result<Omit<HistoryInterface, 'readAt'>>> => {
  const logs = () => db.schema('delivery').from('workout_logs')
  const [list, recent] = await Promise.all([
    run(logs().select('id, version, assignment_id, tenant_id, title, discipline_code, started_at, completed_at, editable_until, duration_s, rpe, notes, felt, items, items_total, scores, set_results(item_key, set_no, segment_no, exercise_id, reps, load_g, weight_mode, load_level, rir, distance_m, duration_ms, calories)')
      .eq('athlete_user_id', userId).order('completed_at', { ascending: false }).limit(limit + 1)),
    run(logs().select('completed_at, duration_s').eq('athlete_user_id', userId).gte('completed_at', since)),
  ])
  for (const part of [list, recent]) if (part.error) return { data: null, error: part.error }
  return {
    data: {
      hasMore: list.data!.length > limit,
      recent: recent.data!.map((r) => ({ at: r.completed_at, seconds: r.duration_s })),
      logs: list.data!.slice(0, limit).map((l) => ({
        id: l.id, version: l.version, assignmentId: l.assignment_id, tenantId: l.tenant_id, title: l.title, discipline: l.discipline_code,
        startedAt: l.started_at, completedAt: l.completed_at, editableUntil: l.editable_until, seconds: l.duration_s, rpe: l.rpe, notes: l.notes ?? '',
        felt: l.felt as Record<string, number>, items: l.items as DoneLogInterface['items'], itemsTotal: l.items_total, scores: l.scores as unknown as DoneLogInterface['scores'],
        sets: [...l.set_results].sort((a, b) => a.set_no - b.set_no || a.segment_no - b.segment_no).map((s) => ({
          itemKey: s.item_key, ...(s.exercise_id && { exerciseId: s.exercise_id }),
          values: Object.fromEntries(VALUES.filter((k) => s[k] !== null).map((k) => [k, s[k]])) as SetValues,
        })),
      })),
    },
    error: null,
  }
}
export const supaDeleteLog = (id: string) => run(db.schema('delivery').rpc('delete_workout_log', { p_log_id: id }))
export const supaReadWorkout = async (assignmentId: string): Promise<Result<AssignmentInterface>> => {
  const { data, error } = await run(db.schema('delivery').from('assignments').select(WORKOUT_COLUMNS).eq('id', assignmentId).single())
  return error ? { data: null, error } : { data: toAssignment(data), error: null }
}
