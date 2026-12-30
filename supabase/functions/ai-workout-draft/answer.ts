import { z } from 'zod'

// Lo único que la IA puede responder. Todo es obligatorio y "vacío" es "": así cabe en los límites
// de campos opcionales de la API y siempre llega completo. No hay ningún campo para enlaces.
export const answerSchema = z.object({
  reason: z.string(),
  blocks: z.array(z.object({
    name: z.string(),
    base_type: z.enum(['sets', 'amrap', 'emom', 'for_time', 'intervals', 'free']),
    rounds: z.string(),
    time_cap: z.string(),
    interval: z.string(),
    work: z.string(),
    rest: z.string(),
    notes: z.string(),
    review: z.string(),
    items: z.array(z.object({
      name: z.string(),
      exercise_id: z.string(),
      similar_ids: z.array(z.string()),
      group: z.string(),
      primary_muscles: z.array(z.string()),
      secondary_muscles: z.array(z.string()),
      sets: z.string(),
      amount_kind: z.enum(['reps', 'time', 'distance', 'calories']),
      amount: z.string(),
      load_unit: z.enum(['none', 'weight', 'kg', 'lb', 'pct_1rm', 'pct_bw', 'band', 'machine']),
      load: z.string(),
      load_mode: z.enum(['total', 'per_hand', 'added', 'assisted']),
      rir: z.string(),
      rpe: z.string(),
      tempo: z.string(),
      rest: z.string(),
      unilateral: z.boolean(),
      superset_next: z.boolean(),
      notes: z.string(),
      review: z.string(),
    })),
  })),
})
export type Answer = z.infer<typeof answerSchema>

const ENUMS = new Set(['base_type', 'amount_kind', 'load_unit', 'load_mode'])
// Los valores de lista pueden llegar con otras mayúsculas.
export const readAnswer = (json: string): Answer =>
  answerSchema.parse(JSON.parse(json, (key, value) => (ENUMS.has(key) && typeof value === 'string' ? value.toLowerCase() : value)))
