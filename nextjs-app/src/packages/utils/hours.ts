import type { RuleInterface } from '@/packages/types/AppointmentInterface'
import { timeOf } from './dates'

// Minutos desde medianoche en la zona del coach.
export const minutesOf = (at: string, timezone: string): number => parseClock(timeOf(at, timezone))
export const parseClock = (text: string): number => { const [h, m] = text.split(':').map(Number); return h * 60 + m }
export const clock = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
// 0:00, 0:30 … para elegir horarios
export const HALF_HOURS = Array.from({ length: 49 }, (_, i) => i * 30)
// 9 o 9:30, como se dice al hablar
export const shortClock = (minutes: number): string => (minutes % 60 ? clock(minutes) : String(minutes / 60))

export const clashes = (rules: RuleInterface[], rule: RuleInterface): boolean => rules.some((x) => x !== rule && x.weekday === rule.weekday && x.start < rule.end && rule.start < x.end)
export const wrongRule = (rules: RuleInterface[], rule: RuleInterface): 'badOrder' | 'clash' | null => (rule.end <= rule.start ? 'badOrder' : clashes(rules, rule) ? 'clash' : null)
