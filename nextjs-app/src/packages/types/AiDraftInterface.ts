import type { ContentInterface } from './WorkoutInterface.ts'

// Lo que la IA no resolvió. Envuelve al contenido del editor; no se guarda con la rutina.
export interface MissingInterface {
  name: string // como lo escribió el coach
  similar: string[] // hasta 3 ids de ejercicios que sí puede usar
  group: string
  muscles: { code: string; role: 'primary' | 'secondary' }[]
}
export type ReviewField = 'note' | 'sets' | 'amount' | 'load' | 'rir' | 'rpe' | 'tempo' | 'rest' | 'rounds' | 'time_cap' | 'interval' | 'work' | 'long' | 'cut'
export interface ReviewInterface { field: ReviewField; text: string }
export interface AiDraftInterface {
  content: ContentInterface // los ejercicios sin resolver no traen exercise_id
  written: Record<string, string> // llave del ejercicio → nombre que escribió el coach, si es distinto
  missing: Record<string, MissingInterface> // llave del ejercicio
  review: Record<string, ReviewInterface[]> // llave del ejercicio o del bloque
}
export interface AiUsageInterface { used: number; max: number; renews_on: string; max_input_chars: number; is_available: boolean }
