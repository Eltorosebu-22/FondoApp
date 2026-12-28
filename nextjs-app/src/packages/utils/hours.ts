import { timeOf } from './dates'

// Minutos desde medianoche en la zona del coach.
export const minutesOf = (at: string, timezone: string): number => parseClock(timeOf(at, timezone))
export const parseClock = (text: string): number => { const [h, m] = text.split(':').map(Number); return h * 60 + m }
export const clock = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
// 0:00, 0:30 … para elegir horarios
export const HALF_HOURS = Array.from({ length: 49 }, (_, i) => i * 30)
