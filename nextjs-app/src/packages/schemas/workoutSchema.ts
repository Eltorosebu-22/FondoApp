import { z } from 'zod'
import { isVideoUrl } from '../utils/video.ts'
import type { BlockInterface, ContentInterface, ItemInterface, LoadInterface, Range, SetInterface, TechniqueInterface } from '../types/WorkoutInterface.ts'

// Las mismas reglas que training.valid_workout_content. Lo usan el editor y la función de rutinas con IA.
// Si cambia una, cambia la otra: `node tests/workout-schema.mjs` comprueba que coinciden.
const whole = (min: number, max: number) => z.number().int().min(min).max(max)
const halves = (min: number, max: number) => z.number().min(min).max(max).multipleOf(0.5)
const range = (value: z.ZodNumber): z.ZodType<Range> =>
  z.union([value, z.strictObject({ min: value, max: value }).refine((r) => r.min <= r.max)])
const text = (max: number) => z.string().refine((s) => { const { length } = [...s]; return length >= 1 && length <= max })
const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
const key = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/)

const mode = z.enum(['total', 'per_hand', 'added', 'assisted']).optional()
const load: z.ZodType<LoadInterface> = z.discriminatedUnion('unit', [
  z.strictObject({ unit: z.literal('none'), mode }),
  z.strictObject({ unit: z.literal('kg'), mode, value: range(whole(0, 1_000_000)) }),
  z.strictObject({ unit: z.literal('pct_1rm'), mode, value: range(halves(1, 150)) }),
  z.strictObject({ unit: z.literal('pct_bw'), mode, value: range(halves(1, 500)) }),
  z.strictObject({ unit: z.literal('band'), mode, value: whole(1, 5) }),
  z.strictObject({ unit: z.literal('machine'), mode, value: range(whole(1, 100)) }),
  z.strictObject({ unit: z.literal('rpe'), mode, value: range(halves(1, 10)) }),
])

const pause = whole(1000, 300_000)
const technique: z.ZodType<TechniqueInterface> = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('straight') }),
  z.strictObject({ type: z.literal('cluster'), groups: whole(2, 20), reps: whole(1, 50), pause_ms: pause }),
  z.strictObject({ type: z.literal('drop_set'), drops: whole(1, 10), drop_pct: whole(1, 90) }),
  z.strictObject({ type: z.literal('rest_pause'), pauses: whole(1, 10), pause_ms: pause }),
  z.strictObject({ type: z.literal('myo_reps'), mini_sets: whole(1, 20), reps: whole(1, 50), pause_ms: pause }),
])

const set: z.ZodType<SetInterface> = z.strictObject({
  kind: z.enum(['warmup', 'normal', 'top', 'backoff', 'failure']),
  reps: range(whole(1, 1000)).optional(),
  load: load.optional(),
  rir: range(whole(0, 10)).optional(),
})

export const itemSchema: z.ZodType<ItemInterface> = z.strictObject({
  key,
  type: z.enum(['exercise', 'cardio', 'interval', 'station', 'transition']),
  exercise_id: uuid.optional(),
  alternative_exercise_id: uuid.optional(),
  sets: range(whole(1, 100)).optional(),
  reps: z.union([range(whole(1, 1000)), z.string().regex(/^[0-9]{1,3}(-[0-9]{1,3}){1,19}$/)]).optional(),
  load: load.optional(),
  rir: range(whole(0, 10)).optional(),
  rpe: range(halves(1, 10)).optional(),
  technique: technique.optional(),
  rounds: range(whole(1, 100)).optional(),
  work_ms: whole(1000, 86_400_000).optional(),
  rest_ms: whole(0, 3_600_000).optional(),
  rest_after_ms: whole(0, 3_600_000).optional(),
  duration_ms: range(whole(1000, 86_400_000)).optional(),
  distance_m: range(whole(1, 500_000)).optional(),
  calories: range(whole(1, 10_000)).optional(),
  pace_ms_per_km: range(whole(60_000, 3_600_000)).optional(),
  pace_effort: z.enum(['easy', 'medium', 'hard']).optional(),
  pace_unit: z.enum(['500m', 'mi']).optional(),
  hr_zone: range(whole(1, 5)).optional(),
  power_w: range(whole(1, 3000)).optional(),
  cadence_rpm: range(whole(1, 300)).optional(),
  height_cm: whole(1, 300).optional(),
  incline_pct: range(halves(0, 50)).optional(),
  unilateral: z.boolean().optional(),
  superset_next: z.boolean().optional(),
  notes: text(500).optional(),
  video_url: z.string().refine(isVideoUrl).optional(),
  tempo: z.array(z.union([z.literal('X'), whole(0, 60)])).length(4).optional(),
  set_list: z.array(set).min(1).max(30).optional(),
}).refine((item) => item.type !== 'exercise' || item.exercise_id !== undefined, { path: ['exercise_id'] })
  .refine((item) => item.pace_effort === undefined || item.pace_ms_per_km === undefined, { path: ['pace_effort'] })
  .refine((item) => item.pace_unit === undefined || item.pace_ms_per_km !== undefined, { path: ['pace_unit'] })

const count = whole(1, 100)
const ms = whole(1, 86_400_000)
const PARAMETERS = {
  sets: z.strictObject({ sets: count.optional(), group_size: count.optional() }),
  amrap: z.strictObject({ time_cap_ms: ms.optional() }),
  emom: z.strictObject({ interval_ms: ms.optional(), rounds: count.optional() }),
  for_time: z.strictObject({ rounds: count.optional(), time_cap_ms: ms.optional() }),
  intervals: z.strictObject({ rounds: count.optional(), work_ms: ms.optional(), rest_ms: whole(0, 86_400_000).optional() }),
  free: z.strictObject({}),
}
const block: z.ZodType<BlockInterface> = z.strictObject({
  key,
  name: text(60),
  base_type: z.enum(['sets', 'amrap', 'emom', 'for_time', 'intervals', 'free']),
  format_id: uuid.optional(),
  parameters: z.record(z.string(), z.unknown()).optional(),
  notes: text(500).optional(),
  items: z.array(itemSchema).max(40),
}).refine((b) => PARAMETERS[b.base_type].safeParse(b.parameters ?? {}).success, { path: ['parameters'] }) as unknown as z.ZodType<BlockInterface>

// Tamaño como lo mide Postgres: su texto lleva un espacio después de cada coma y de cada dos puntos.
const spaces = (value: unknown): number => {
  if (typeof value !== 'object' || value === null) return 0
  const parts = Object.values(value).filter((v) => v !== undefined)
  return Math.max(parts.length - 1, 0) + (Array.isArray(value) ? 0 : parts.length) + parts.reduce((sum: number, v) => sum + spaces(v), 0)
}
const isUnique = (keys: string[]) => new Set(keys).size === keys.length

export const contentSchema: z.ZodType<ContentInterface> = z.strictObject({ schema: z.literal(1), blocks: z.array(block).max(20) })
  .refine(({ blocks }) => isUnique(blocks.map((b) => b.key)) && isUnique(blocks.flatMap((b) => b.items.map((i) => i.key))))
  .refine((content) => new TextEncoder().encode(JSON.stringify(content)).length + spaces(content) <= 100_000)
