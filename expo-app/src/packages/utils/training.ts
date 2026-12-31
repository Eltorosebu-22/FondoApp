import type { AssignmentInterface, MaxInterface } from '../types/PlanInterface'
import type { UnitsInterface } from '../types/SessionInterface'
import type { LogInterface, MaxOffer, NewMax, ScoreValues, SetValues, TrainingInterface } from '../types/TrainingInterface'
import type { BlockInterface, ItemInterface, Range } from '../types/WorkoutInterface'
import { allItems, distanceText, durationText, loadOfPercent, maxOf, PLATE_STEP, weightText } from './workout'

// Un paso es un ejercicio, o un bloque completo cuando se hace de corrido (AMRAP, EMOM, por tiempo, intervalos).
export type Step = { key: string; block: BlockInterface; item: ItemInterface | null }
export const stepsOf = (workout: AssignmentInterface): Step[] => workout.content.blocks.flatMap((block): Step[] =>
  block.base_type === 'sets' || block.base_type === 'free' ? block.items.map((item) => ({ key: item.key, block, item })) : block.items.length ? [{ key: `block:${block.key}`, block, item: null }] : [])

// Si lo cambió por la alternativa, todo lo demás (apunte, video, máximo, músculos) es del que sí hace.
export const chosen = (item: ItemInterface, swapped: string[]): ItemInterface =>
  swapped.includes(item.key) && item.alternative_exercise_id ? { ...item, exercise_id: item.alternative_exercise_id, alternative_exercise_id: item.exercise_id, video_url: undefined } : item

const low = (range: Range) => (typeof range === 'number' ? range : range.min)
const high = (range: Range) => (typeof range === 'number' ? range : range.max)
export const setCount = (item: ItemInterface): number =>
  item.set_list?.length ?? (item.sets !== undefined ? high(item.sets) : item.rounds !== undefined ? high(item.rounds) : typeof item.reps === 'string' ? item.reps.split('-').length : 1)

// Lo que pidió el coach para esa serie. De un rango se toma lo menor; una carga que no se sabe queda vacía, nunca se inventa.
export const targetOf = (item: ItemInterface, index: number, maxes: MaxInterface[], units: UnitsInterface): SetValues => {
  const set = item.set_list?.[index]
  const load = set?.load ?? item.load
  const target: SetValues = {}
  const reps = set?.reps ?? item.reps
  if (typeof reps === 'string') { const parts = reps.split('-'); target.reps = Number(parts[Math.min(index, parts.length - 1)]) } else if (reps !== undefined) target.reps = low(reps)
  else if (item.duration_ms !== undefined) target.duration_ms = low(item.duration_ms)
  else if (item.distance_m !== undefined) target.distance_m = low(item.distance_m)
  else if (item.calories !== undefined) target.calories = low(item.calories)
  else if (item.work_ms !== undefined) target.duration_ms = item.work_ms
  if (load?.value !== undefined) {
    const value = low(load.value)
    const max = maxOf(maxes, item.exercise_id)
    if (load.unit === 'kg') target.load_g = value
    else if (load.unit === 'pct_1rm' && max) target.load_g = loadOfPercent(max, value, units)
    else if (load.unit === 'band' || load.unit === 'machine') target.load_level = value
    if (target.load_g !== undefined) target.weight_mode = load.mode ?? 'total'
  }
  return target
}

export type AmountField = 'reps' | 'duration_ms' | 'distance_m' | 'calories' | 'load_g' | 'load_level'
// Cómo se escribe cada cantidad: `size` es cuánto vale una unidad en lo que guarda la base.
export interface Measure { field: AmountField; label: string; size: number; jump: number; max: number }
export const amountMeasure = (item: ItemInterface, target: SetValues, units: UnitsInterface): Measure | null => {
  if (target.duration_ms !== undefined) return target.duration_ms % 60_000 ? { field: 'duration_ms', label: 'seconds', size: 1000, jump: 5, max: 86_400 } : { field: 'duration_ms', label: 'minutes', size: 60_000, jump: 1, max: 1440 }
  if (target.distance_m !== undefined) {
    if (target.distance_m < 1000) return { field: 'distance_m', label: 'meters', size: 1, jump: 50, max: 500_000 }
    return units.distance === 'mi' ? { field: 'distance_m', label: 'miles', size: 1609.344, jump: 0.1, max: 310 } : { field: 'distance_m', label: 'km', size: 1000, jump: 0.1, max: 500 }
  }
  if (target.calories !== undefined) return { field: 'calories', label: 'calories', size: 1, jump: 1, max: 10_000 }
  return item.type === 'transition' ? null : item.type === 'exercise' || target.reps !== undefined ? { field: 'reps', label: 'reps', size: 1, jump: 1, max: 10_000 } : { field: 'duration_ms', label: 'minutes', size: 60_000, jump: 1, max: 1440 }
}
export const loadMeasure = (item: ItemInterface, index: number, units: UnitsInterface): Measure | null => {
  const load = item.set_list?.[index]?.load ?? item.load
  if (item.type !== 'exercise' || load?.unit === 'none') return null
  if (load?.unit === 'band' || load?.unit === 'machine') return { field: 'load_level', label: load.unit, size: 1, jump: 1, max: load.unit === 'band' ? 5 : 100 }
  return units.weight === 'lb' ? { field: 'load_g', label: 'lb', size: 453.59237, jump: 5, max: 2200 } : { field: 'load_g', label: 'kg', size: 1000, jump: 2.5, max: 1000 }
}

export const setText = (set: SetValues, units: UnitsInterface): string => {
  const amount = [
    set.reps !== undefined && String(set.reps), set.duration_ms !== undefined && durationText(set.duration_ms),
    set.distance_m !== undefined && distanceText(set.distance_m, units.distance), set.calories !== undefined && `${set.calories} cal`,
  ].filter(Boolean).join(', ')
  const load = set.load_g !== undefined ? weightText(set.load_g, units) : set.load_level !== undefined ? `nivel ${set.load_level}` : ''
  return amount && load ? `${amount} × ${load}` : amount ? (set.reps !== undefined ? `${amount} reps` : amount) : load
}
export const scoreText = (score: ScoreValues): string => [
  score.rounds !== undefined && (score.rounds === 1 ? '1 ronda' : `${score.rounds} rondas`), Boolean(score.reps) && `${score.reps} reps`, score.duration_ms !== undefined && durationText(score.duration_ms),
].filter(Boolean).join(' y ')

export const isStepDone = (t: TrainingInterface, step: Step): boolean =>
  t.seen.includes(step.key) || (step.item ? (t.sets[step.key]?.length ?? 0) > 0 : t.scores[step.block.key] !== undefined)
// Completa: todas sus series. Hecha: al menos una.
export const isStepFull = (t: TrainingInterface, step: Step): boolean => t.seen.includes(step.key) || (step.item ? (t.sets[step.key]?.length ?? 0) >= setCount(step.item) : t.scores[step.block.key] !== undefined)

const LEFT_OPEN_MS = 2 * 3_600_000
// Si dejó la rutina abierta y volvió horas después, terminó con lo último que anotó.
export const endOf = (t: TrainingInterface, now: number): number => (now - t.lastAt > LEFT_OPEN_MS ? t.lastAt : now)

// Con una repetición, el máximo es lo que levantó (ADR-087). De 2 a 10 se estima con Epley, hacia abajo; solo peso total (ADR-049).
export const maxOffers = (t: TrainingInterface, maxes: MaxInterface[], units: UnitsInterface): MaxOffer[] => {
  const best = new Map<string, number>()
  const step = PLATE_STEP[units.weight]
  for (const raw of allItems(t.workout.content)) {
    const { exercise_id: id } = chosen(raw, t.swapped)
    if (!id) continue
    for (const { reps, load_g, weight_mode } of t.sets[raw.key] ?? []) {
      if (!reps || reps > 10 || !load_g || weight_mode !== 'total') continue
      const grams = reps === 1 ? load_g : Math.round(Math.floor((load_g * (1 + reps / 30) + 1) / step) * step)
      best.set(id, Math.max(best.get(id) ?? 0, grams))
    }
  }
  return [...best].flatMap(([exerciseId, grams]) => {
    const before = maxOf(maxes, exerciseId)
    const name = t.workout.exercises.find((e) => e.id === exerciseId)?.name
    // Medio kilo de margen: al pasar de libras a gramos el mismo máximo puede variar un gramo.
    return name && grams >= 1000 && grams <= 1_000_000 && grams > (before ?? 0) + 500 ? [{ exerciseId, name, grams, before }] : []
  })
}

export const toLog = (t: TrainingInterface, now: number, rpe: number | null, notes: string, noName: string): LogInterface => {
  const { workout } = t
  const steps = stepsOf(workout)
  const items = allItems(workout.content)
  const end = Math.max(endOf(t, now), t.startedAt)
  const start = Math.max(t.startedAt, end - 86_400_000)
  const nameOf = (id?: string) => workout.exercises.find((e) => e.id === id)?.name ?? noName
  const isSwapped = (item: ItemInterface) => t.swapped.includes(item.key) && item.alternative_exercise_id !== undefined
  const sets = items.flatMap((item) => (t.sets[item.key] ?? []).map((set, i) => ({ ...set, item_key: item.key, set_no: i + 1, ...(isSwapped(item) && { exercise_id: item.alternative_exercise_id }) })))
  const scores = Object.entries(t.scores).map(([block_key, score]) => ({ ...score, block_key }))
  const guided = steps.some((s) => t.seen.includes(s.key) && !(s.item ? t.sets[s.key]?.length : t.scores[s.block.key]))
  return {
    id: t.logId, ...(workout.id && { assignment_id: workout.id, snapshot_id: workout.snapshotId }), title: workout.title,
    ...(/^[a-z_]{1,40}$/.test(workout.discipline) && { discipline_code: workout.discipline }),
    started_at: t.edit?.startedAt ?? new Date(start).toISOString(), completed_at: t.edit?.completedAt ?? new Date(end).toISOString(), duration_s: t.edit?.seconds ?? Math.round((end - start) / 1000),
    tracking: sets.length + scores.length === 0 ? 'guided' : guided ? 'mixed' : 'sets',
    ...(rpe !== null && { rpe }), ...(notes.trim() && { notes: notes.trim() }), ...(t.felt && Object.keys(t.felt).length > 0 && { felt: t.felt }),
    completed_items: steps.filter((s) => isStepDone(t, s)).flatMap((s) => (s.item ? [s.item.key] : s.block.items.map((i) => i.key))),
    items: items.map((i) => ({ key: i.key, name: nameOf(i.exercise_id), ...(i.exercise_id && { exercise_id: i.exercise_id }) })),
    sets, scores,
  }
}
export const asMax = ({ exerciseId, grams, name }: NewMax): MaxInterface => ({ exerciseId, baseId: null, grams, name, byAthlete: true })
// Solo identifica el registro, no protege nada: la base revisa de quién es. Hermes no trae crypto.randomUUID.
export const newId = (): string => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.floor(Math.random() * 16); return (c === 'x' ? r : (r & 3) | 8).toString(16) })
