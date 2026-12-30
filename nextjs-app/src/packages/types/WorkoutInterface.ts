export type Range = number | { min: number; max: number }
export type LoadUnit = 'none' | 'kg' | 'pct_1rm' | 'pct_bw' | 'band' | 'machine' | 'rpe'
export type WeightMode = 'total' | 'per_hand' | 'added' | 'assisted'
export interface LoadInterface { unit: LoadUnit; value?: Range; mode?: WeightMode }
export type SetKind = 'warmup' | 'normal' | 'top' | 'backoff' | 'failure'
export interface SetInterface { kind: SetKind; reps?: Range; load?: LoadInterface; rir?: Range }
export type TechniqueInterface =
  | { type: 'straight' }
  | { type: 'cluster'; groups: number; reps: number; pause_ms: number }
  | { type: 'drop_set'; drops: number; drop_pct: number }
  | { type: 'rest_pause'; pauses: number; pause_ms: number }
  | { type: 'myo_reps'; mini_sets: number; reps: number; pause_ms: number }

// Igual a training.valid_item. kg en gramos, distancia en metros, tiempos en ms.
export interface ItemInterface {
  key: string
  type: 'exercise' | 'cardio' | 'interval' | 'station' | 'transition'
  exercise_id?: string
  alternative_exercise_id?: string
  sets?: Range
  reps?: Range | string
  load?: LoadInterface
  rir?: Range
  rpe?: Range
  technique?: TechniqueInterface
  rounds?: Range
  work_ms?: number
  rest_ms?: number
  rest_after_ms?: number
  duration_ms?: Range
  distance_m?: Range
  calories?: Range
  pace_ms_per_km?: Range
  pace_unit?: '500m' | 'mi' // cómo se lee el ritmo exacto; sin él, por km
  pace_effort?: 'easy' | 'medium' | 'hard' // o el ritmo exacto, no los dos
  hr_zone?: Range
  power_w?: Range
  cadence_rpm?: Range
  height_cm?: number
  incline_pct?: Range
  unilateral?: boolean
  superset_next?: boolean
  notes?: string
  video_url?: string
  tempo?: (number | 'X')[]
  set_list?: SetInterface[]
}
export type BaseType = 'sets' | 'amrap' | 'emom' | 'for_time' | 'intervals' | 'free'
export type FormatParameters = Partial<Record<'sets' | 'group_size' | 'time_cap_ms' | 'interval_ms' | 'rounds' | 'work_ms' | 'rest_ms', number>>
export interface BlockInterface {
  key: string
  name: string
  base_type: BaseType
  format_id?: string
  parameters?: FormatParameters
  notes?: string
  items: ItemInterface[]
}
export interface ContentInterface { schema: 1; blocks: BlockInterface[] }

export interface DraftInterface {
  title: string
  objective: string
  discipline: string
  difficulty: 'easy' | 'medium' | 'hard'
  minutes: number | null
  notes: string
  content: ContentInterface
}
export interface ExerciseInterface {
  id: string
  name: string
  group: string
  mine: boolean
  archived: boolean
  equipment: string[]
  videoUrl: string | null
  notes: string | null
  muscles: { code: string; region: string; role: 'primary' | 'secondary' }[]
}
export interface FormatInterface { id: string; name: string; baseType: BaseType; parameters: FormatParameters; mine: boolean; category: string; inUse: boolean }
export interface DisciplineInterface { code: string; name: string; mine: boolean; inUse: boolean }
export interface CatalogInterface {
  disciplines: DisciplineInterface[]
  exercises: ExerciseInterface[]
  formats: FormatInterface[]
  groups: { code: string; name: string }[]
  regions: { code: string; name: string }[]
  muscles: { code: string; name: string; region: string }[]
  useAfondo: boolean
}
export interface WorkoutInterface {
  id: string
  title: string
  discipline: string
  minutes: number | null
  visibility: 'private' | 'athletes' | 'public'
  exerciseIds: string[]
  isEmpty: boolean
  hasDraft: boolean // cambios que aún no pasan a la rutina
  deleted: boolean
}
export interface VersionInterface { version: number; replacedAt: string; draft: DraftInterface }
export interface BuilderInterface {
  mode: 'workout' | 'assignment' | 'program' // la plantilla, la copia de un atleta o la de un día de un programa
  id: string
  token: string // versión de la rutina, o copia vigente de lo asignado
  athlete: { id: string; name: string; date: string } | null
  program?: { id: string; title: string; week: number; weekday: number }
  saved: DraftInterface // la rutina como está hoy
  draft: DraftInterface // lo que se está armando
  draftToken: string | null // del último borrador guardado; null = no hay
  draftAt: string | null // cuándo se guardó, si se retoma uno
  versions: VersionInterface[]
}
