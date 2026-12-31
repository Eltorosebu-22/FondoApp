import type { HomeInterface } from '../types/HomeInterface.ts'
import type { EnrollmentInterface, MoveEnd, ProgramPlanInterface } from '../types/EnrollmentInterface.ts'
import { addDays, mondayOf } from './dates.ts'

export const WARN_PER_DAY = 4 // desde aquí se avisa; cuántas pone lo decide el coach (ADR-078)
export const MAX_PER_DAY = 6
export const MAX_ADDONS = 2

export interface WhenInterface { mode: 'start' | 'end'; day: string; count: 'week' | 'day' }
// count: 'week' respeta los días de la semana; 'day' cuenta desde el día elegido.
export const planDates = (plan: ProgramPlanInterface, { mode, day, count }: WhenInterface, today: string) => {
  const length = plan.phases.length * 7
  const first = mode === 'start' ? day : addDays(day, count === 'week' ? 0 : 1 - length)
  const anchor = count === 'day' ? first : addDays(mondayOf(first), mode === 'end' ? 7 - length : 0)
  const end = addDays(anchor, length - 1)
  const start = mode === 'start' ? day : anchor < today ? today : anchor
  const all = plan.offsets.map((n) => addDays(anchor, n))
  const dates = all.filter((d) => d >= start).sort()
  return { anchor, start, end, dates, skipped: all.length - dates.length, isValid: start >= today && start <= end && end <= addDays(today, 365) && dates.length > 0 }
}

// El día del calendario que le toca a un día del programa, con lo que se ha recorrido. Igual que delivery.plan_day.
const planDay = (day: string, gaps: EnrollmentInterface['gaps']) => gaps.reduce((d, gap) => (d >= gap.from ? addDays(d, gap.days) : d), day)

// Pausa sin fecha: no se sabe cuándo termina.
export const isOpenPause = (e: EnrollmentInterface) => !!e.pausedFrom && !e.pausedUntil

// 'soon': se pausa más adelante. 'open': en pausa sin fecha de regreso.
export const pauseOf = (e: EnrollmentInterface, today: string): 'soon' | 'dated' | 'open' | null =>
  !e.pausedFrom || (e.pausedUntil && e.pausedUntil <= today) ? null : today < e.pausedFrom ? 'soon' : e.pausedUntil ? 'dated' : 'open'

// 0 = todavía no empieza. En pausa se queda en la semana en que se detuvo.
export const weekOfEnrollment = (e: EnrollmentInterface, today: string): number => {
  const day = isOpenPause(e) && e.pausedFrom! < today ? e.pausedFrom! : today
  if (day < e.start) return 0
  for (let week = e.phases.length; week > 1; week--) if (planDay(addDays(e.anchor, (week - 1) * 7), e.gaps) <= day) return week
  return 1
}

// Qué semana del programa cae cada día. Los días en pausa o ya recortados no salen.
export const weeksByDay = (e: EnrollmentInterface): Map<string, number> => new Map(
  Array.from({ length: e.phases.length * 7 }, (_, n): [string, number] => [planDay(addDays(e.anchor, n), e.gaps), Math.floor(n / 7) + 1])
    .filter(([day]) => day >= e.start && day <= e.end && !(isOpenPause(e) && day >= e.pausedFrom!)))

export interface ShiftInterface {
  moving: { id: string; date: string; enrollmentId: string | null }[]
  staying: { date: string }[]
  picked: EnrollmentInterface[]
  others: EnrollmentInterface[]
  days: number
  end: MoveEnd
}
// Cómo queda antes de confirmar. La base lo vuelve a revisar todo.
export const previewShift = ({ moving, staying, picked, others, days, end }: ShiftInterface) => {
  const ends = picked.map((e) => ({ enrollment: e, end: end === 'keep' || (days < 0 && e.isEndFixed) ? e.end : addDays(e.end, days) }))
  const endOf = new Map(ends.map((x) => [x.enrollment.id, x.end]))
  const after = moving.map((m) => ({ ...m, date: addDays(m.date, days) }))
  const fits = after.filter((m) => m.date <= (endOf.get(m.enrollmentId ?? '') ?? m.date))
  const totals = new Map<string, number>()
  for (const { date } of [...staying, ...fits]) totals.set(date, (totals.get(date) ?? 0) + 1)
  const [date, total] = [...totals].filter(([day]) => fits.some((m) => m.date === day)).sort((a, b) => b[1] - a[1])[0] ?? ['', 0]
  return {
    ends, moved: fits.length, dropped: after.length - fits.length, busiest: { date, total },
    clash: others.find((o) => o.isMain && ends.some((x) => x.enrollment.isMain && o.start <= x.end && (isOpenPause(o) || o.end >= x.enrollment.start))),
    late: ends.filter((x) => x.enrollment.goal && x.end > x.enrollment.goal.date),
  }
}

const ENDING_DAYS = 5
// Lo que hay que recordarle al coach: quién sigue en pausa sin fecha y a quién se le acaba el programa.
export const programNotices = (list: EnrollmentInterface[], today: string) : HomeInterface['programs'] => list.flatMap((e): HomeInterface['programs'] => {
  if (pauseOf(e, today) === 'open') return [{ athleteId: e.athleteId, kind: 'paused' as const, title: e.title, date: e.pausedFrom! }]
  const isEnding = e.isMain && e.start <= today && e.end <= addDays(today, ENDING_DAYS) && !list.some((o) => o.athleteId === e.athleteId && o.isMain && o.start > e.end)
  return isEnding ? [{ athleteId: e.athleteId, kind: 'ending' as const, title: e.title, date: e.end }] : []
})
