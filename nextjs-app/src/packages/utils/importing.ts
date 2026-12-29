import { DISCIPLINES, type Discipline } from '@/packages/constants/disciplines'
import type { ExerciseForm } from '@/packages/supabase/services/apiCatalog'
import type { CatalogInterface, DraftInterface, ItemInterface, LoadInterface, Range } from '@/packages/types/WorkoutInterface'
import { plain } from './text'
import { isVideoUrl } from './video'
import { mapRange, newKey, parseRange, parseReps, toGrams, type WeightUnit } from './workout'

// Los mismos títulos sirven para la plantilla, para importar y para la copia de datos.
export const EXERCISE_COLUMNS = ['Nombre', 'Grupo', 'Músculos principales', 'Músculos que ayudan', 'Material', 'Video', 'Cómo se hace'] as const
export const WORKOUT_COLUMNS = ['Rutina', 'Tipo', 'Bloque', 'Ejercicio', 'Series', 'Reps', 'Carga', 'Distancia (m)', 'Duración (min)', 'Descanso (s)', 'Notas'] as const
export const DISCIPLINE_NAMES: Record<Discipline, string> = { strength: 'Fuerza', running: 'Carrera', hybrid: 'Híbrido', mobility: 'Movilidad', functional: 'Funcional' }
const MAX = { exercises: 500, workouts: 100, items: 40, blocks: 20 }

export type ProblemKey = 'needName' | 'long' | 'repeated' | 'have' | 'group' | 'muscle' | 'gear' | 'video' | 'discipline' | 'needExercise' | 'exercise' | 'sets' | 'reps' | 'load' | 'distance' | 'duration' | 'rest' | 'tooMany'
export interface ProblemInterface { row: number; key: ProblemKey; value: string }
export interface ImportInterface<T> { ready: T[]; problems: ProblemInterface[] }

const same = (text: string) => plain(text).replace(/\s+/g, ' ').trim()
const list = (text: string) => text.split(/[,;]/).map((x) => x.trim()).filter(Boolean)

// Filas con sus valores por título, sin importar el orden, los acentos ni las mayúsculas. null = faltan títulos.
const readRows = <C extends string>(table: string[][], columns: readonly C[], needed: readonly C[]) => {
  const head = table.findIndex((row) => row.some(Boolean))
  const titles = (table[head] ?? []).map(same)
  const at = Object.fromEntries(columns.map((c) => [c, titles.indexOf(same(c))])) as Record<C, number>
  if (needed.some((c) => at[c] < 0)) return null
  return table.map((row, i) => ({ row: i + 1, get: (c: C) => row[at[c]]?.trim() ?? '', isEmpty: !row.some(Boolean) })).filter((x) => x.row > head + 1 && !x.isEmpty)
}

export const readExercises = (table: string[][], catalog: CatalogInterface): ImportInterface<ExerciseForm> | null => {
  const rows = readRows(table, EXERCISE_COLUMNS, ['Nombre', 'Grupo'])
  if (!rows) return null
  const groups = new Map(catalog.groups.map((g) => [same(g.name), g.code]))
  // 'Cuádriceps' es una zona: incluye todos sus músculos.
  const muscles = new Map<string, string[]>([...catalog.muscles.map((m): [string, string[]] => [same(m.name), [m.code]]), ...catalog.regions.map((r): [string, string[]] => [same(r.name), catalog.muscles.filter((m) => m.region === r.code).map((m) => m.code)])])
  const mine = new Set(catalog.exercises.filter((e) => e.mine).map((e) => same(e.name)))
  const seen = new Set<string>()
  const out: ImportInterface<ExerciseForm> = { ready: [], problems: [] }
  for (const { row, get } of rows) {
    const bad = (key: ProblemKey, value = '') => { out.problems.push({ row, key, value }) }
    const name = get('Nombre')
    const group = groups.get(same(get('Grupo')))
    const [main, help] = [list(get('Músculos principales')), list(get('Músculos que ayudan'))]
    const unknown = [...main, ...help].find((m) => !muscles.has(same(m)))
    const equipment = list(get('Material'))
    if (!name) bad('needName')
    else if (name.length > 120) bad('long', name.slice(0, 40))
    else if (mine.has(same(name))) bad('have', name)
    else if (seen.has(same(name))) bad('repeated', name)
    else if (!group) bad('group', get('Grupo'))
    else if (unknown) bad('muscle', unknown)
    else if (equipment.length > 10 || equipment.some((x) => x.length > 40)) bad('gear')
    else if (get('Video') && !isVideoUrl(get('Video'))) bad('video')
    else if (get('Cómo se hace').length > 2000) bad('long', name)
    else if (out.ready.length >= MAX.exercises) { bad('tooMany', String(MAX.exercises)); break } else {
      seen.add(same(name))
      const primary = new Set(main.flatMap((m) => muscles.get(same(m)) ?? []))
      const secondary = new Set(help.flatMap((m) => muscles.get(same(m)) ?? []).filter((m) => !primary.has(m)))
      out.ready.push({ name, group, equipment, videoUrl: get('Video'), notes: get('Cómo se hace'), muscles: [...[...primary].map((code) => ({ code, role: 'primary' as const })), ...[...secondary].map((code) => ({ code, role: 'secondary' as const }))] })
    }
  }
  return out
}

// '80 kg' · '80 a 90 kg' · '175 lb' · '75%' · 'RPE 8' · '80' (en la unidad del coach). null = no se entiende.
export const parseLoad = (text: string, unit: WeightUnit): LoadInterface | null => {
  const clean = same(text)
  const found = clean.match(/^(rpe )?([\d.,]+(?:\s*(?:-|a)\s*[\d.,]+)?)\s*(kg|lb|lbs|%|% 1rm|% de su 1rm)?$/)
  const range = found && parseRange(found[2])
  if (!found || range === null) return null
  const ends = typeof range === 'number' ? [range, range] : [range.min, range.max]
  const isHalf = ends.every((n) => Number.isInteger(n * 2))
  if (found[1]) return !found[3] && isHalf && ends[0] >= 1 && ends[1] <= 10 ? { unit: 'rpe', value: range } : null
  // Excel guarda 75% como 0.75.
  const share = !found[3] && ends[1] <= 1.5 ? mapRange(range, (n) => Math.round(n * 200) / 2) : null
  if (share !== null || found[3]?.startsWith('%')) {
    const value = share ?? range
    const [min, max] = typeof value === 'number' ? [value, value] : [value.min, value.max]
    return min >= 1 && max <= 150 && Number.isInteger(min * 2) && Number.isInteger(max * 2) ? { unit: 'pct_1rm', value } : null
  }
  const value = mapRange(range, (n) => toGrams(n, found[3] ? (found[3] === 'kg' ? 'kg' : 'lb') : unit))
  return (typeof value === 'number' ? value : value.max) <= 1_000_000 ? { unit: 'kg', value, mode: 'total' } : null
}

const within = (range: Range | null, min: number, max: number): range is Range =>
  range !== null && (typeof range === 'number' ? [range] : [range.min, range.max]).every((n) => Number.isInteger(n) && n >= min && n <= max)

// Una fila por ejercicio. Las filas con el mismo nombre de rutina van juntas, en el orden del archivo.
export const readWorkouts = (table: string[][], catalog: CatalogInterface, titles: string[], unit: WeightUnit): ImportInterface<DraftInterface> | null => {
  const rows = readRows(table, WORKOUT_COLUMNS, ['Rutina', 'Ejercicio'])
  if (!rows) return null
  const kinds = new Map(DISCIPLINES.flatMap((d) => [[same(DISCIPLINE_NAMES[d]), d], [d, d]] as const))
  // Si hay dos con el mismo nombre, gana el del coach.
  const usable = catalog.exercises.filter((e) => !e.archived && (e.mine || catalog.useAfondo)).sort((a, b) => Number(a.mine) - Number(b.mine))
  const exercises = new Map(usable.map((e) => [same(e.name), e.id]))
  const have = new Set(titles.map(same))
  const drafts = new Map<string, DraftInterface>()
  const broken = new Set<string>()
  const out: ImportInterface<DraftInterface> = { ready: [], problems: [] }
  let last = ''
  for (const { row, get } of rows) {
    const title = get('Rutina') || last
    last = title
    const key = same(title)
    // Una rutina a medias confunde más de lo que ayuda: con una fila mal, no entra completa.
    const bad = (problem: ProblemKey, value = '') => { out.problems.push({ row, key: problem, value }); broken.add(key) }
    if (!title) { bad('needName'); continue }
    if (title.length > 120) { bad('long', title.slice(0, 40)); continue }
    if (have.has(key)) { if (!broken.has(key)) bad('have', title); continue }
    if (!drafts.has(key) && drafts.size >= MAX.workouts) { bad('tooMany', String(MAX.workouts)); break }
    const kind = get('Tipo') ? kinds.get(same(get('Tipo'))) : undefined
    if (get('Tipo') && !kind) { bad('discipline', get('Tipo')); continue }
    const draft = drafts.get(key) ?? { title, objective: '', discipline: kind ?? 'strength', difficulty: 'medium', minutes: null, notes: '', content: { schema: 1, blocks: [] } }
    drafts.set(key, draft)

    const name = get('Ejercicio')
    const id = exercises.get(same(name))
    const num = (text: string) => parseRange(text)
    const sets = get('Series') ? num(get('Series')) : undefined
    const reps = get('Reps') ? parseReps(get('Reps')) : undefined
    const load = get('Carga') ? parseLoad(get('Carga'), unit) : undefined
    const distance = get('Distancia (m)') ? num(get('Distancia (m)')) : undefined
    const minutes = get('Duración (min)') ? num(get('Duración (min)')) : undefined
    const time = minutes ? mapRange(minutes, (n) => Math.round(n * 60) * 1000) : minutes
    const rest = get('Descanso (s)') ? Number(get('Descanso (s)').replace(',', '.')) : undefined
    if (!name) { bad('needExercise'); continue }
    if (!id) { bad('exercise', name); continue }
    if (sets !== undefined && !within(sets, 1, 100)) { bad('sets', get('Series')); continue }
    if (reps !== undefined && typeof reps !== 'string' && !within(reps, 1, 1000)) { bad('reps', get('Reps')); continue }
    if (load === null) { bad('load', get('Carga')); continue }
    if (distance !== undefined && !within(distance, 1, 500_000)) { bad('distance', get('Distancia (m)')); continue }
    if (time !== undefined && !within(time, 1000, 86_400_000)) { bad('duration', get('Duración (min)')); continue }
    if (rest !== undefined && !(Number.isInteger(rest) && rest >= 0 && rest <= 3600)) { bad('rest', get('Descanso (s)')); continue }
    if (get('Notas').length > 500) { bad('long', name); continue }

    const item: ItemInterface = {
      key: newKey(), type: 'exercise', exercise_id: id, ...(sets !== undefined && { sets }), ...(reps !== undefined && { reps }), ...(load && { load }),
      ...(distance !== undefined && { distance_m: distance }), ...(time !== undefined && { duration_ms: time }), ...(rest !== undefined && { rest_ms: rest * 1000 }), ...(get('Notas') && { notes: get('Notas') }),
    }
    const blocks = draft.content.blocks
    const block = get('Bloque').slice(0, 60) || blocks.at(-1)?.name || 'Bloque principal'
    if (blocks.at(-1)?.name !== block) {
      if (blocks.length >= MAX.blocks) { bad('tooMany', String(MAX.blocks)); continue }
      blocks.push({ key: newKey(), name: block, base_type: 'sets', parameters: {}, items: [] })
    }
    const items = blocks[blocks.length - 1].items
    if (items.length >= MAX.items) { bad('tooMany', String(MAX.items)); continue }
    items.push(item)
  }
  out.ready = [...drafts].filter(([key]) => !broken.has(key)).map(([, draft]) => draft)
  return out
}
