// Días como 'YYYY-MM-DD' en la zona del coach. Nunca se usa la zona del navegador ni del servidor.
export const dayOf = (at: Date | string, timezone: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at))

export const addDays = (day: string, n: number): string => {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + n)
  return date.toISOString().slice(0, 10)
}

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const format = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', ...options }).format(new Date(`${day}T00:00:00Z`))

// 1 = lunes … 7 = domingo
export const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay() || 7
export const mondayOf = (day: string): string => addDays(day, 1 - weekdayOf(day))
export const weekOf = (day: string, start: 'monday' | 'sunday'): string => (start === 'monday' ? mondayOf(day) : addDays(day, -(weekdayOf(day) % 7)))
export const daysFrom = (day: string, count: number): string[] => Array.from({ length: count }, (_, i) => addDays(day, i))
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
export const isDay = (text: unknown): text is string => typeof text === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text))
export const weekdayName = (day: string) => capital(format(day, { weekday: 'short' }).replace('.', ''))

export const monthYear = (day: string) => format(day, { month: 'long', year: 'numeric' })
export const longDay = (day: string) => capital(format(day, { weekday: 'long', day: 'numeric', month: 'long' }))
export const inDay = (day: string) => format(day, { weekday: 'long', day: 'numeric', month: 'long' })
export const shortDay = (day: string) => capital(format(day, { weekday: 'short', day: 'numeric', month: 'short' }).replaceAll('.', ''))
export const dayMonth = (day: string) => format(day, { day: 'numeric', month: 'short' }).replaceAll('.', '')

export const timeOf = (at: Date | string, timezone: string): string =>
  new Intl.DateTimeFormat('es-MX', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at))

// 'Hoy', 'Ayer' o 'Sáb 19 dic'
export const relativeDay = (day: string, today: string): string =>
  day === today ? 'Hoy' : day === addDays(today, -1) ? 'Ayer' : shortDay(day)

// Instante UTC de una hora local en la zona dada. Se corrige dos veces por los cambios de horario.
export const instantOf = (day: string, minutes: number, timezone: string): Date => {
  const wall = Date.parse(`${day}T00:00:00Z`) + minutes * 60_000
  const offset = (at: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
      }).formatToParts(new Date(at)).map((x) => [x.type, Number(x.value)]),
    )
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - at
  }
  return new Date(wall - offset(wall - offset(wall)))
}
export const longDate = (day: string) => format(day, { day: 'numeric', month: 'long', year: 'numeric' })
