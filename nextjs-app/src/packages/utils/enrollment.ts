import type { EnrollmentInterface, ProgramPlanInterface } from '../types/EnrollmentInterface.ts'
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

// 0 = todavía no empieza.
export const weekOfEnrollment = (e: EnrollmentInterface, today: string): number =>
  today < e.start ? 0 : Math.min(e.phases.length, Math.floor((Date.parse(today) - Date.parse(e.anchor)) / 604_800_000) + 1)
