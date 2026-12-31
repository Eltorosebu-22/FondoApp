import type { FeeInterface, FeeUnit } from '@/packages/types/FeesInterface'
import { addDays, daysBetween } from './dates'

export const SOON_DAYS = 3
export type FeeStatus = 'none' | 'class' | 'settled' | 'due' | 'soon' | 'ok'
export const expires = (unit: FeeUnit) => unit !== 'once' && unit !== 'class'

// Igual que roster.next_due: el 31 de enero pasa al 28 de febrero y luego al 31 de marzo.
export const nextDue = (due: string, unit: FeeUnit, count: number, day: number, times: number): string => {
  if (unit === 'day' || unit === 'week') return addDays(due, count * times * (unit === 'week' ? 7 : 1))
  const [year, month] = due.split('-').map(Number)
  const index = month - 1 + count * times * (unit === 'year' ? 12 : 1)
  const last = new Date(Date.UTC(year, index + 1, 0)).getUTCDate()
  return new Date(Date.UTC(year, index, Math.min(day, last))).toISOString().slice(0, 10)
}
const after = (fee: FeeInterface, times: number) => nextDue(fee.dueOn!, fee.unit, fee.count, fee.dueDay ?? 1, times)

// Cómo va hoy: cuántos pagos se le juntaron y cuánto suman.
export const feeState = (fee: FeeInterface | null, today: string): { status: FeeStatus; owed: number; times: number } => {
  if (!fee) return { status: 'none', owed: 0, times: 0 }
  if (fee.unit === 'class') return { status: 'class', owed: 0, times: 0 }
  if (!fee.dueOn) return { status: 'settled', owed: 0, times: 0 }
  if (fee.dueOn < today) {
    let times = 1
    if (fee.unit !== 'once') while (after(fee, times) < today) times++
    return { status: 'due', owed: fee.amount * times - fee.credit, times }
  }
  return { status: daysBetween(today, fee.dueOn) <= SOON_DAYS ? 'soon' : 'ok', owed: fee.amount - fee.credit, times: 0 }
}

// Lo que pasará al anotar un pago. La base hace la misma cuenta.
export const previewPayment = (fee: FeeInterface, amount: number, isComplete: boolean): { missing: number; dueOn: string | null; credit: number } => {
  if (!fee.dueOn) return { missing: 0, dueOn: null, credit: 0 }
  const total = fee.credit + amount
  const times = Math.floor(total / fee.amount)
  const missing = Math.max(0, fee.amount - total)
  if (missing && !isComplete) return { missing, dueOn: fee.dueOn, credit: total }
  if (fee.unit === 'once') return { missing, dueOn: null, credit: 0 }
  return { missing, dueOn: after(fee, Math.max(1, times)), credit: missing ? 0 : total % fee.amount }
}

// «1,200.50» → 120050. null si no es un monto.
export const centsOf = (text: string): number | null => {
  const clean = text.replace(/[\s$,]/g, '')
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(clean)) return null
  const cents = Math.round(Number(clean) * 100)
  return cents >= 1 && cents <= 100_000_000 ? cents : null
}
export const pesosOf = (cents: number): string => String(cents / 100)
