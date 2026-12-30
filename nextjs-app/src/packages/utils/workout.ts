import type { BlockInterface, ContentInterface, ItemInterface, LoadInterface, Range } from '../types/WorkoutInterface.ts'

export type WeightUnit = 'kg' | 'lb'
const GRAMS = { kg: 1000, lb: 453.59237 }
const trim = (n: number, digits = 1) => String(Number(n.toFixed(digits)))

export const newKey = () => crypto.randomUUID().slice(0, 8)
export const mapRange = (range: Range, fn: (n: number) => number): Range =>
  typeof range === 'number' ? fn(range) : { min: fn(range.min), max: fn(range.max) }
export const rangeText = (range: Range, show: (n: number) => string = String): string =>
  typeof range === 'number' ? show(range) : `${show(range.min)} a ${show(range.max)}`

// '8' → 8 · '8-10' → rango · otra cosa → null. Acepta coma decimal.
export const parseRange = (text: string): Range | null => {
  const found = text.trim().replaceAll(',', '.').match(/^(\d+(?:\.\d+)?)(?:\s*(?:-|a)\s*(\d+(?:\.\d+)?))?$/)
  if (!found) return null
  const [min, max] = [Number(found[1]), found[2] === undefined ? null : Number(found[2])]
  if (max === null || max === min) return min
  return max > min ? { min, max } : null
}
export const editRange = (range: Range | undefined): string => (range === undefined ? '' : typeof range === 'number' ? String(range) : `${range.min}-${range.max}`)

// Además acepta esquemas como '10-8-6'. '10-8' baja: es esquema, no rango.
export const parseReps = (text: string): Range | string | null => {
  const range = parseRange(text)
  if (range !== null) return range
  const scheme = text.replaceAll(' ', '')
  return /^\d{1,3}(-\d{1,3}){1,19}$/.test(scheme) ? scheme : null
}

export const weightText = (grams: number, unit: WeightUnit): string => `${trim(grams / GRAMS[unit])} ${unit}`
export const toGrams = (value: number, unit: WeightUnit): number => Math.round(value * GRAMS[unit])
export const fromGrams = (grams: number, unit: WeightUnit): number => Number(trim(grams / GRAMS[unit], 2))

export const durationText = (ms: number): string => {
  const total = Math.round(ms / 1000)
  if (total < 60) return `${total} s`
  if (total % 60 === 0) return total % 3600 === 0 ? `${total / 3600} h` : `${total / 60} min`
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')} min`
}
export const distanceText = (meters: number, unit: 'km' | 'mi' = 'km'): string =>
  unit === 'mi' ? (meters >= 400 ? `${trim(meters / 1609.344, 2)} mi` : `${meters} m`) : meters >= 1000 ? `${trim(meters / 1000, 2)} km` : `${meters} m`

const BANDS = ['muy ligera', 'ligera', 'media', 'fuerte', 'muy fuerte']
const MODES = { total: '', per_hand: ' por mano', added: ' de lastre', assisted: ' de ayuda' }
export const loadText = (load: LoadInterface | undefined, unit: WeightUnit): string => {
  if (!load || load.unit === 'none' || load.value === undefined) return ''
  const value = load.value
  const mode = MODES[load.mode ?? 'total']
  switch (load.unit) {
    case 'kg': return `${rangeText(value, (g) => trim(g / GRAMS[unit]))} ${unit}${mode}`
    case 'pct_1rm': return `${rangeText(value)}% de su 1RM`
    case 'pct_bw': return `${rangeText(value)}% de su peso`
    case 'band': return `banda ${BANDS[(value as number) - 1]}`
    case 'machine': return `nivel ${rangeText(value)}`
    default: return `RPE ${rangeText(value)}`
  }
}

const EFFORTS = { easy: 'suave', medium: 'medio', hard: 'fuerte' }
// Kilómetros que mide cada unidad. El ritmo siempre se guarda por km.
export const PACE_KM = { km: 1, '500m': 0.5, mi: 1.609344 }
const PACE_NAMES = { km: 'km', '500m': '500 m', mi: 'milla' }
const clockText = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
export const paceText = (item: ItemInterface): string => {
  if (item.pace_effort) return `ritmo ${EFFORTS[item.pace_effort]}`
  const unit = item.pace_unit ?? 'km'
  return item.pace_ms_per_km === undefined ? '' : `${rangeText(item.pace_ms_per_km, (ms) => clockText(ms * PACE_KM[unit]))} por ${PACE_NAMES[unit]}`
}

const pct = (item: ItemInterface) => [
  item.duration_ms !== undefined && rangeText(item.duration_ms, durationText),
  item.distance_m !== undefined && rangeText(item.distance_m, (m) => distanceText(m)),
  item.calories !== undefined && `${rangeText(item.calories)} cal`,
]

// Lo que pide el coach, en una línea: '3 × 8 a 10, 80 kg'.
export const itemText = (item: ItemInterface, unit: WeightUnit): string => {
  const reps = item.reps === undefined ? '' : typeof item.reps === 'string' ? item.reps : rangeText(item.reps)
  const sets = item.set_list ? `${item.set_list.length} series distintas` : item.sets !== undefined ? rangeText(item.sets) : ''
  const amount = pct(item).filter(Boolean).join(', ')
  const main = item.set_list ? sets : sets && (reps || amount) ? `${sets} × ${reps || amount}` : sets ? `${sets} series` : reps ? `${reps} reps` : amount
  return [main, reps && amount, item.set_list ? '' : loadText(item.load, unit), paceText(item), item.unilateral && 'por lado'].filter(Boolean).join(', ')
}

export const allItems = (content: ContentInterface): ItemInterface[] => content.blocks.flatMap((block) => block.items)
// Lo que la IA no encontró en la biblioteca: hay que elegirlo o crearlo antes de guardar.
export const isUnresolved = (item: ItemInterface): boolean => item.type === 'exercise' && !item.exercise_id
export const blockText = (block: BlockInterface): string => {
  const p = block.parameters ?? {}
  const rounds = p.rounds ? `${p.rounds} rondas` : ''
  switch (block.base_type) {
    case 'amrap': return p.time_cap_ms ? `AMRAP ${durationText(p.time_cap_ms)}` : 'AMRAP'
    case 'emom': return ['EMOM', p.interval_ms && `cada ${durationText(p.interval_ms)}`, rounds].filter(Boolean).join(', ')
    case 'for_time': return ['Por tiempo', rounds, p.time_cap_ms && `límite ${durationText(p.time_cap_ms)}`].filter(Boolean).join(', ')
    case 'intervals': return ['Intervalos', rounds, p.work_ms && `${durationText(p.work_ms)} de trabajo`, p.rest_ms && `${durationText(p.rest_ms)} de descanso`].filter(Boolean).join(', ')
    case 'free': return 'Libre'
    default: return 'Series y reps'
  }
}
