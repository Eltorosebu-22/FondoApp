import type { ItemInterface, Range } from '@/packages/types/WorkoutInterface'
import { editRange, parseRange, parseReps } from './workout'

export type AmountKind = 'reps' | 'time' | 'distance' | 'calories'
type Field = 'reps' | 'duration_ms' | 'distance_m' | 'calories'
export const AMOUNTS: Record<AmountKind, { field: Field; start: Partial<ItemInterface> }> = {
  reps: { field: 'reps', start: { reps: 10 } },
  time: { field: 'duration_ms', start: { duration_ms: 300_000 } },
  distance: { field: 'distance_m', start: { distance_m: 1000 } },
  calories: { field: 'calories', start: { calories: 12 } },
}
export const amountKind = (item: ItemInterface): AmountKind =>
  item.duration_ms !== undefined ? 'time' : item.distance_m !== undefined ? 'distance' : item.calories !== undefined ? 'calories' : 'reps'

const within = (range: Range | null, min: number, max: number, whole = true): Range | null => {
  if (range === null) return null
  const all = typeof range === 'number' ? [range] : [range.min, range.max]
  return all.every((n) => n >= min && n <= max && (!whole || Number.isInteger(n))) ? range : null
}
export const intRange = (text: string, min: number, max: number) => within(parseRange(text), min, max)

// '6' = minutos · '1:30' = minuto y medio · '45s' = segundos
const toMs = (text: string): number | null => {
  const clock = text.match(/^(\d{1,3}):([0-5]\d)$/)
  if (clock) return (Number(clock[1]) * 60 + Number(clock[2])) * 1000
  const plain = text.match(/^(\d{1,4}(?:[.,]\d+)?)\s*(s|seg|min|m|h)?$/i)
  if (!plain) return null
  const unit = (plain[2] ?? 'min').toLowerCase()
  return Math.round(Number(plain[1].replace(',', '.')) * (unit.startsWith('s') ? 1 : unit === 'h' ? 3600 : 60)) * 1000
}
const span = (text: string, convert: (part: string) => number | null): Range | null => {
  const parts = text.trim().split(/\s*-\s*/)
  const [min, max] = parts.map(convert)
  if (parts.length > 2 || min === null || max === null) return null
  return max === undefined || max === min ? min : max > min ? { min, max } : null
}
// '800' o '800 m' · '5 km'
const toMeters = (text: string): number | null => {
  const found = text.match(/^(\d+(?:[.,]\d+)?)\s*(km|k|m)?$/i)
  return found ? Math.round(Number(found[1].replace(',', '.')) * (found[2]?.toLowerCase().startsWith('k') ? 1000 : 1)) : null
}

export const parseAmount = (kind: AmountKind, text: string): Range | string | null => {
  switch (kind) {
    case 'reps': { const reps = parseReps(text); return typeof reps === 'string' ? reps : within(reps, 1, 1000) }
    case 'time': return within(span(text, toMs), 1000, 86_400_000)
    case 'distance': return within(span(text, toMeters), 1, 500_000)
    default: return within(parseRange(text), 1, 10_000)
  }
}

const clock = (ms: number) => { const s = Math.round(ms / 1000); return s % 60 === 0 ? String(s / 60) : s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const meters = (m: number) => (m >= 1000 ? `${m / 1000} km` : `${m} m`)
const both = (range: Range, show: (n: number) => string) => (typeof range === 'number' ? show(range) : `${show(range.min)}-${show(range.max)}`)
// El valor guardado, escrito como lo teclearía el coach.
export const amountText = (item: ItemInterface): string => {
  if (item.duration_ms !== undefined) return both(item.duration_ms, clock)
  if (item.distance_m !== undefined) return both(item.distance_m, meters)
  if (item.calories !== undefined) return editRange(item.calories)
  return typeof item.reps === 'string' ? item.reps : editRange(item.reps)
}
