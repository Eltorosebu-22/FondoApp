import type { CalendarChange } from '@/packages/supabase/services/apiDelivery'
import type { AssignmentInterface } from '@/packages/types/AthleteDetailInterface'
import { addDays, weekdayOf } from './dates'

export type Cell = AssignmentInterface & { pending: boolean }

// Lo guardado más los cambios que faltan por guardar.
export const withChanges = (saved: AssignmentInterface[], changes: CalendarChange[], titleOf: (workoutId: string) => string): Cell[] => {
  const cells = new Map<string, Cell>(saved.map((a) => [a.id, { ...a, pending: false }]))
  for (const change of changes) {
    const old = cells.get(change.id)
    if (change.op === 'cancel') cells.delete(change.id)
    else if (change.op === 'move' && old) cells.set(change.id, { ...old, date: change.date, pending: true })
    else if (change.op === 'add') cells.set(change.id, { id: change.id, athleteId: change.athlete_user_id, workoutId: change.workout_id, title: titleOf(change.workout_id), date: change.date, status: 'scheduled', isCustom: false, minutes: null, pending: true })
    else if (change.op === 'copy') {
      const source = saved.find((a) => a.id === change.from_assignment_id)
      if (source) cells.set(change.id, { ...source, id: change.id, athleteId: change.athlete_user_id, date: change.date, status: 'scheduled', pending: true })
    }
  }
  return [...cells.values()]
}

const isNew = (change: CalendarChange) => change.op === 'add' || change.op === 'copy'
export const moveTo = (changes: CalendarChange[], id: string, date: string): CalendarChange[] =>
  changes.some((c) => c.id === id && c.op !== 'cancel') ? changes.map((c) => (c.id === id && c.op !== 'cancel' ? { ...c, date } : c)) : [...changes, { op: 'move', id, date }]
export const remove = (changes: CalendarChange[], id: string): CalendarChange[] => {
  const rest = changes.filter((c) => c.id !== id)
  return changes.some((c) => c.id === id && isNew(c)) ? rest : [...rest, { op: 'cancel', id }]
}
export const add = (athleteId: string, workoutId: string, date: string): CalendarChange => ({ op: 'add', id: crypto.randomUUID(), athlete_user_id: athleteId, workout_id: workoutId, date })

// Días para "cada lunes y miércoles durante N semanas". weekdays: 1 = lunes … 7 = domingo.
export const repeatDays = (from: string, weekdays: number[], weeks: number): string[] =>
  Array.from({ length: weeks * 7 }, (_, i) => addDays(from, i)).filter((day) => weekdays.includes(weekdayOf(day)))
