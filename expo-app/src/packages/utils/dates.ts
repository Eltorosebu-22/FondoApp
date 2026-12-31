// Días como 'YYYY-MM-DD'. "Hoy" es el día del teléfono: la persona entrena donde está.
const two = (n: number) => String(n).padStart(2, '0')
export const today = (at = new Date()): string => `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`

export const addDays = (day: string, n: number): string => {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + n)
  return date.toISOString().slice(0, 10)
}
// 1 = lunes … 7 = domingo
export const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay() || 7
export const weekOf = (day: string, start: 'monday' | 'sunday'): string => addDays(day, start === 'monday' ? 1 - weekdayOf(day) : -(weekdayOf(day) % 7))

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const format = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', ...options }).format(new Date(`${day}T00:00:00Z`))
export const dayNumber = (day: string) => String(Number(day.slice(8)))
export const dayLetter = (day: string) => 'LMMJVSD'[weekdayOf(day) - 1]
export const longDay = (day: string) => capital(format(day, { weekday: 'long', day: 'numeric', month: 'long' }))
export const shortDay = (day: string) => capital(format(day, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\.| de(?= )/g, ''))
export const weekdayName = (day: string) => capital(format(day, { weekday: 'short' }).replace('.', ''))
export const monthShort = (day: string) => capital(format(day, { month: 'short' }).replace('.', ''))
export const monthName = (day: string) => capital(format(day, { month: 'long' }))
export const timeOf = (instant: string) => { const at = new Date(instant); return `${two(at.getHours())}:${two(at.getMinutes())}` }
