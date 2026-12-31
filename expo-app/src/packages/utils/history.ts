import type { DoneLogInterface } from '../types/HistoryInterface'
import type { AssignmentInterface } from '../types/PlanInterface'
import type { LogInterface, SetValues, TrainingInterface } from '../types/TrainingInterface'
import type { ItemInterface } from '../types/WorkoutInterface'
import { stepsOf } from './training'
import { allItems } from './workout'

// Lo que terminó y aún no llega a la base, con la misma forma que lo ya guardado.
export const pendingAsDone = (log: LogInterface): DoneLogInterface => ({
  id: log.id, version: 0, assignmentId: log.assignment_id ?? null, tenantId: null, title: log.title, discipline: log.discipline_code ?? null,
  startedAt: log.started_at, completedAt: log.completed_at, editableUntil: '', seconds: log.duration_s, rpe: log.rpe ?? null, notes: log.notes ?? '', felt: log.felt ?? {},
  items: log.items.filter((i) => log.completed_items.includes(i.key)), itemsTotal: log.items.length,
  sets: log.sets.map(({ item_key, set_no: _, exercise_id, ...values }) => ({ itemKey: item_key, ...(exercise_id && { exerciseId: exercise_id }), values })), scores: log.scores,
})

// Si ya no entrena con ese coach, la rutina original no está: se arma una con lo que hizo.
const rebuild = (log: DoneLogInterface): AssignmentInterface => ({
  id: '', tenantId: '', snapshotId: '', title: log.title, discipline: log.discipline ?? '', minutes: null, date: log.completedAt.slice(0, 10), status: 'completed', notes: '',
  exercises: log.items.map((i) => ({ id: i.exercise_id ?? i.key, name: i.name, video_url: null, technique_notes: null, muscles: [] })),
  content: { schema: 1, blocks: [{ key: 'hecho', name: log.title, base_type: 'sets', items: log.items.map((i): ItemInterface => {
    const sets = log.sets.filter((s) => s.itemKey === i.key)
    const first: SetValues = sets[0]?.values ?? {}
    return {
      key: i.key, type: 'exercise', exercise_id: i.exercise_id ?? i.key, sets: Math.max(1, sets.length),
      ...(first.duration_ms !== undefined ? { duration_ms: first.duration_ms } : first.distance_m !== undefined ? { distance_m: first.distance_m } : first.calories !== undefined ? { calories: first.calories } : { reps: first.reps }),
      ...(first.load_level !== undefined && { load: { unit: 'machine' } }), ...(first.weight_mode && { load: { unit: 'kg', mode: first.weight_mode } }),
    }
  }) }] },
})

// De un registro guardado a uno abierto, para corregirlo.
export const fromLog = (log: DoneLogInterface, original: AssignmentInterface | null, userId: string): TrainingInterface => {
  const workout = original ?? rebuild(log)
  const sets: TrainingInterface['sets'] = {}
  for (const s of log.sets) (sets[s.itemKey] ??= []).push(s.values)
  const scores = Object.fromEntries(log.scores.map(({ block_key, ...score }) => [block_key, score]))
  const done = new Set(log.items.map((i) => i.key))
  return {
    logId: log.id, userId, workout, step: 0, sets, scores, felt: log.felt, startedAt: Date.parse(log.startedAt), lastAt: Date.parse(log.completedAt),
    seen: stepsOf(workout).filter((s) => (s.item ? done.has(s.key) && !sets[s.key] : !scores[s.block.key] && s.block.items.some((i) => done.has(i.key)))).map((s) => s.key),
    swapped: allItems(workout.content).filter((i) => i.alternative_exercise_id && log.sets.some((s) => s.itemKey === i.key && s.exerciseId === i.alternative_exercise_id)).map((i) => i.key),
    edit: { version: log.version, startedAt: log.startedAt, completedAt: log.completedAt, seconds: log.seconds, rpe: log.rpe, notes: log.notes },
  }
}
