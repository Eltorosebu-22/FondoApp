import type { AnalysisAthlete } from '@/packages/supabase/services/apiRoster'

export interface AnalysisInterface {
  from: string; to: string; today: string; assigned: number; completed: number; effort: number | null; previous: { assigned: number; completed: number } | null
  weeks: { start: string; assigned: number; completed: number }[]; disciplines: { code: string; name?: string; completed: number }[]; athletes: AnalysisAthlete[]
  workouts: { workout_id: string; title: string; assigned: number; completed: number; effort: number | null; planned_min: number | null; actual_min: number | null }[]
}
