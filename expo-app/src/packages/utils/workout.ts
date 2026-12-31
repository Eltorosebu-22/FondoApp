import type { BlockInterface, ContentInterface, ItemInterface, LoadInterface, Range } from '../types/WorkoutInterface'
import type { ExerciseInterface, MaxInterface } from '../types/PlanInterface'
import type { UnitsInterface } from '../types/SessionInterface'

// Lo que pide el coach, escrito para quien entrena. Mismas reglas que el panel (nextjs-app, utils/workout.ts).
export const GRAMS = { kg: 1000, lb: 453.59237 }
const trim = (n: number, digits = 1) => String(Number(n.toFixed(digits)))
const rangeText = (range: Range, show: (n: number) => string = String): string =>
  typeof range === 'number' ? show(range) : `${show(range.min)} a ${show(range.max)}`

export const durationText = (ms: number): string => {
  const total = Math.round(ms / 1000)
  if (total < 60) return `${total} s`
  if (total % 60 === 0) return total % 3600 === 0 ? `${total / 3600} h` : `${total / 60} min`
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')} min`
}
export const distanceText = (meters: number, unit: 'km' | 'mi'): string =>
  unit === 'mi' ? (meters >= 400 ? `${trim(meters / 1609.344, 2)} mi` : `${meters} m`) : meters >= 1000 ? `${trim(meters / 1000, 2)} km` : `${meters} m`

export const weightText = (grams: number, units: UnitsInterface) => `${trim(grams / GRAMS[units.weight])} ${units.weight}`
// El menor cambio con discos: 2.5 kg o 5 lb.
export const PLATE_STEP = { kg: 2500, lb: 5 * GRAMS.lb }
export const loadOfPercent = (max: number, pct: number, units: UnitsInterface) => Math.round(Math.round((max * pct) / 100 / PLATE_STEP[units.weight]) * PLATE_STEP[units.weight])
const BANDS = ['muy ligera', 'ligera', 'media', 'fuerte', 'muy fuerte']
const MODES = { total: '', per_hand: ' por mano', added: ' de lastre', assisted: ' de ayuda' }
// Con su máximo a la mano, el porcentaje se lee en kilos.
export const loadText = (load: LoadInterface | undefined, units: UnitsInterface, max?: number): string => {
  if (!load || load.unit === 'none' || load.value === undefined) return ''
  const { value } = load
  const weight = (grams: number) => trim(grams / GRAMS[units.weight])
  const mode = MODES[load.mode ?? 'total']
  switch (load.unit) {
    case 'kg': return `${rangeText(value, weight)} ${units.weight}${mode}`
    case 'pct_1rm': return max ? `${rangeText(value, (pct) => weight(loadOfPercent(max, pct, units)))} ${units.weight}${mode} (${rangeText(value)}%)` : `${rangeText(value)}% de tu 1RM`
    case 'pct_bw': return `${rangeText(value)}% de tu peso`
    case 'band': return `banda ${BANDS[(value as number) - 1]}`
    case 'machine': return `nivel ${rangeText(value)}`
    default: return `RPE ${rangeText(value)}`
  }
}

const EFFORTS = { easy: 'suave', medium: 'medio', hard: 'fuerte' }
const PACE_KM = { km: 1, '500m': 0.5, mi: 1.609344 }
const PACE_NAMES = { km: 'km', '500m': '500 m', mi: 'milla' }
const clock = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
export const paceText = (item: ItemInterface): string => {
  if (item.pace_effort) return `ritmo ${EFFORTS[item.pace_effort]}`
  const unit = item.pace_unit ?? 'km'
  return item.pace_ms_per_km === undefined ? '' : `${rangeText(item.pace_ms_per_km, (ms) => clock(ms * PACE_KM[unit]))} por ${PACE_NAMES[unit]}`
}

// '3 × 8 a 10', '6 min', '12 cal'
export const amountText = (item: ItemInterface, units: UnitsInterface): string => {
  const reps = item.reps === undefined ? '' : typeof item.reps === 'string' ? item.reps : rangeText(item.reps)
  const amount = [
    item.duration_ms !== undefined && rangeText(item.duration_ms, durationText),
    item.distance_m !== undefined && rangeText(item.distance_m, (m) => distanceText(m, units.distance)),
    item.calories !== undefined && `${rangeText(item.calories)} cal`,
  ].filter(Boolean).join(', ')
  if (item.set_list) return `${item.set_list.length} series`
  const sets = item.sets === undefined ? '' : rangeText(item.sets)
  const main = sets && (reps || amount) ? `${sets} × ${reps || amount}` : sets ? `${sets} series` : reps ? `${reps} reps` : amount
  return [main, reps && amount, item.unilateral && 'por lado'].filter(Boolean).join(', ')
}
export const setLines = (item: ItemInterface, units: UnitsInterface, max?: number): string[] =>
  (item.set_list ?? []).map((set) => [set.reps !== undefined && `${rangeText(set.reps)} reps`, loadText(set.load, units, max), set.rir !== undefined && `RIR ${rangeText(set.rir)}`].filter(Boolean).join(', '))

// Lo que no cabe en la primera línea, en palabras.
export const howLines = (item: ItemInterface): string[] => {
  const lines: string[] = []
  if (item.rir !== undefined) lines.push(`Quédate a ${rangeText(item.rir)} reps del fallo.`)
  if (item.rpe !== undefined) lines.push(`Esfuerzo ${rangeText(item.rpe)} de 10.`)
  const how = item.technique
  if (how?.type === 'cluster') lines.push(`Haz ${how.groups} grupos de ${how.reps}, con ${durationText(how.pause_ms)} entre cada uno.`)
  if (how?.type === 'drop_set') lines.push(`Al terminar, baja el peso ${how.drop_pct}% y sigue. ${how.drops === 1 ? 'Una vez.' : `${how.drops} veces.`}`)
  if (how?.type === 'rest_pause') lines.push(`Llega cerca del fallo, descansa ${durationText(how.pause_ms)} y sigue. ${how.pauses === 1 ? 'Una vez.' : `${how.pauses} veces.`}`)
  if (how?.type === 'myo_reps') lines.push(`Después de la primera serie, haz ${how.mini_sets} de ${how.reps}, con ${durationText(how.pause_ms)} de descanso.`)
  if (item.hr_zone !== undefined) lines.push(`Zona ${rangeText(item.hr_zone)} de pulso.`)
  if (item.power_w !== undefined) lines.push(`${rangeText(item.power_w)} watts.`)
  if (item.cadence_rpm !== undefined) lines.push(`Cadencia de ${rangeText(item.cadence_rpm)}.`)
  if (item.incline_pct !== undefined) lines.push(`Inclinación de ${rangeText(item.incline_pct)}%.`)
  if (item.height_cm !== undefined) lines.push(`Altura de ${item.height_cm} cm.`)
  if (item.superset_next) lines.push('Sin descanso, sigue con el próximo ejercicio.')
  return lines
}
// Bajada, pausa abajo, subida y pausa arriba.
export const tempoText = (tempo: (number | 'X')[]): string => {
  const [down, low, up, high] = tempo
  const say = (n: number | 'X' | undefined, slow: string, fast: string) => (n === undefined || n === 0 ? '' : n === 'X' ? fast : `${slow} ${n} s`)
  const text = [say(down, 'baja en', 'baja rápido'), say(low, 'pausa', ''), say(up, 'sube en', 'sube con fuerza'), say(high, 'pausa arriba', '')].filter(Boolean).join(', ')
  return text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}.` : ''
}
export const restText = (item: ItemInterface): string => { const ms = item.rest_ms ?? item.rest_after_ms; return ms ? durationText(ms) : '' }

export const blockText = (block: BlockInterface): string => {
  const p = block.parameters ?? {}
  const rounds = p.rounds ? `${p.rounds} rondas` : ''
  switch (block.base_type) {
    case 'amrap': return p.time_cap_ms ? `AMRAP ${durationText(p.time_cap_ms)}` : 'AMRAP'
    case 'emom': return ['EMOM', p.interval_ms && `cada ${durationText(p.interval_ms)}`, rounds].filter(Boolean).join(', ')
    case 'for_time': return ['Por tiempo', rounds, p.time_cap_ms && `límite ${durationText(p.time_cap_ms)}`].filter(Boolean).join(', ')
    case 'intervals': return [rounds || 'Intervalos', p.work_ms && `${durationText(p.work_ms)} de trabajo`, p.rest_ms && `${durationText(p.rest_ms)} de descanso`].filter(Boolean).join(', ')
    default: return ''
  }
}
export const allItems = (content: ContentInterface): ItemInterface[] => content.blocks.flatMap((block) => block.items)
// El más reciente. La copia propia de un coach cuenta para el ejercicio de Afondo del que salió.
export const maxOf = (maxes: MaxInterface[], exerciseId?: string): number | undefined =>
  maxes.find((m) => m.exerciseId === exerciseId || (m.baseId !== null && m.baseId === exerciseId))?.grams

const setsOf = (item: ItemInterface) => item.set_list?.length ?? (typeof item.sets === 'number' ? item.sets : item.sets?.min) ?? 1
// Series de los músculos principales, de más a menos. Misma cuenta que el panel.
export const musclesOf = (items: ItemInterface[], exercises: ExerciseInterface[]): { zone: string; sets: number; level: number }[] => {
  const zones: Record<string, number> = {}
  for (const item of items) {
    const found = exercises.find((e) => e.id === item.exercise_id)
    new Set(found?.muscles.filter((m) => m.role === 'primary').map((m) => m.region_code)).forEach((zone) => { zones[zone] = (zones[zone] ?? 0) + setsOf(item) })
  }
  const list = Object.entries(zones).sort((a, b) => b[1] - a[1])
  return list.map(([zone, sets]) => ({ zone, sets, level: Math.ceil((sets / list[0][1]) * 3) }))
}
