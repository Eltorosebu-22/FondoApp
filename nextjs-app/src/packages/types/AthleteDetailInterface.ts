import type { ContentInterface } from './WorkoutInterface'

export interface AthleteProfileInterface { userId: string; relationshipId: string; name: string; whatsapp: string | null; status: 'active' | 'frozen'; since: string; upcoming: number }
export interface AssignmentInterface { id: string; athleteId: string; workoutId: string; title: string; date: string; status: 'scheduled' | 'in_progress' | 'completed'; isCustom: boolean; minutes: number | null; enrollmentId: string | null }
export interface SetResultInterface { item_key: string; set_no: number; segment_no: number; exercise_id: string | null; reps: number | null; load_g: number | null; weight_mode: string | null; load_level: number | null; rir: number | null; distance_m: number | null; duration_ms: number | null; calories: number | null }
export interface LogInterface {
  id: string
  workoutId: string | null
  title: string
  day: string
  minutes: number
  rpe: number | null
  notes: string | null
  felt: Record<string, number>
  regionSets: Record<string, number>
  items: { key: string; name: string; exercise_id?: string }[]
  itemsTotal: number
  scores: { block_key: string; name?: string; rounds?: number; reps?: number; duration_ms?: number }[]
  sets: SetResultInterface[]
  asked: { content: ContentInterface; names: Record<string, string> } | null
}
export interface MaxInterface { id: string; exerciseId: string; name: string; grams: number; day: string; byAthlete: boolean }
