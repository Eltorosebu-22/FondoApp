import type { AssignmentInterface } from './PlanInterface'
import type { WeightMode } from './WorkoutInterface'

export type TrainingMode = 'sets' | 'guided'
// Una serie como la guarda la base: gramos, metros y milisegundos.
export interface SetValues { reps?: number; duration_ms?: number; distance_m?: number; calories?: number; load_g?: number; weight_mode?: WeightMode; load_level?: number; rir?: number }
export interface ScoreValues { rounds?: number; reps?: number; duration_ms?: number; name?: string }
// Lo que se está entrenando. Lleva su propia copia: si el coach cambia o quita la rutina mientras, no se pierde.
export interface TrainingInterface {
  logId: string; userId: string; workout: AssignmentInterface; startedAt: number; lastAt: number; step: number
  sets: Record<string, SetValues[]>; scores: Record<string, ScoreValues>
  seen: string[] // pasos que pasó en "Solo seguir"
  felt?: Record<string, number> // lo que sintió: zona e intensidad de 1 a 3
  edit?: { version: number; startedAt: string; completedAt: string; seconds: number; rpe: number | null; notes: string } // corrige una ya guardada
  swapped: string[] // ejercicios que cambió por la alternativa del coach
}
export interface MaxOffer { exerciseId: string; name: string; grams: number; before?: number }
export interface NewMax { id: string; exerciseId: string; grams: number; name?: string }
export interface LogInterface {
  id: string; assignment_id?: string; snapshot_id?: string; title: string; discipline_code?: string; started_at: string; completed_at: string; duration_s: number
  tracking: 'sets' | 'guided' | 'mixed'; rpe?: number; notes?: string; felt?: Record<string, number>; completed_items: string[]
  items: { key: string; name: string; exercise_id?: string }[]
  sets: (SetValues & { item_key: string; set_no: number; exercise_id?: string })[]
  scores: (ScoreValues & { block_key: string })[]
}
// Su respuesta sobre los datos sensibles. Viaja con la rutina y llega antes que ella.
export interface ConsentInterface { id: string; granted: boolean }
// Terminada y guardada en el teléfono, en espera de llegar a la base. `error`: la base la rechazó y reintentar no la arregla.
// `isSent`: la rutina ya llegó y solo falta algún máximo.
export interface PendingLogInterface { userId: string; log: LogInterface; maxes: NewMax[]; version?: number; consent?: ConsentInterface; isSent: boolean; error: string | null }
