import type { ScoreValues, SetValues } from './TrainingInterface'

export interface DoneSetInterface { itemKey: string; exerciseId?: string; values: SetValues }
// Una rutina hecha. Es de quien la hizo: sigue aquí aunque deje de entrenar con ese coach.
export interface DoneLogInterface {
  id: string; version: number; assignmentId: string | null; tenantId: string | null; title: string; discipline: string | null
  startedAt: string; completedAt: string; editableUntil: string; seconds: number; rpe: number | null; notes: string; felt: Record<string, number>
  items: { key: string; name: string; exercise_id?: string }[]; itemsTotal: number; sets: DoneSetInterface[]; scores: (ScoreValues & { block_key: string })[]
}
export interface HistoryInterface { logs: DoneLogInterface[]; hasMore: boolean; recent: { at: string; seconds: number }[]; readAt: number }
