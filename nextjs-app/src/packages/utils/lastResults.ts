import type { DoneSetInterface } from '../types/LastResultsInterface.ts'
import type { UnitsInterface } from '../types/SessionInterface.ts'
import type { LoadInterface, WeightMode } from '../types/WorkoutInterface.ts'
import { distanceText, durationText, loadText } from './workout.ts'

const amount = (set: DoneSetInterface, units: UnitsInterface): string => [
  set.reps !== null && String(set.reps), set.distance_m !== null && distanceText(set.distance_m, units.distance),
  set.duration_ms !== null && durationText(set.duration_ms), set.calories !== null && `${set.calories} cal`,
].filter(Boolean).join(', ')
const weight = (set: DoneSetInterface, units: UnitsInterface): string =>
  set.load_g !== null ? loadText(usedLoad(set), units.weight) : set.load_level !== null ? `nivel ${set.load_level}` : ''
export const usedLoad = (set: DoneSetInterface): LoadInterface => ({ unit: 'kg', value: set.load_g ?? 0, mode: (set.weight_mode ?? 'total') as WeightMode })
const size = (set: DoneSetInterface) => set.reps ?? set.distance_m ?? set.duration_ms ?? set.calories ?? 0

// La de más carga; con la misma carga, la de más reps.
export const heaviest = (sets: DoneSetInterface[]): DoneSetInterface | null =>
  sets.reduce<DoneSetInterface | null>((best, set) => {
    if (!best) return set
    const more = (set.load_g ?? set.load_level ?? 0) - (best.load_g ?? best.load_level ?? 0)
    return more > 0 || (more === 0 && size(set) > size(best)) ? set : best
  }, null)

// '5 × 97.5 kg': una serie completa. Sin carga, '10 reps'.
export const setLine = (set: DoneSetInterface, units: UnitsInterface): string => {
  const [much, load] = [amount(set, units), weight(set, units)]
  return load ? (much ? `${much} × ${load}` : load) : set.reps !== null && much === String(set.reps) ? `${much} reps` : much
}
// En una línea. Todas iguales: '3 × 5, 97.5 kg'. Distintas: '3 series, hasta 97.5 kg × 5'.
export const lastText = (all: DoneSetInterface[], units: UnitsInterface): string => {
  const sets = all.filter((s) => s.segment_no === 1) // Las bajadas y los grupos de una serie no cuentan como otra.
  const top = heaviest(sets)
  if (!top) return ''
  const [much, load] = [amount(top, units), weight(top, units)]
  if (sets.every((s) => setLine(s, units) === setLine(top, units))) return [much ? `${sets.length} × ${much}` : `${sets.length} series`, load].filter(Boolean).join(', ')
  return `${sets.length} series, hasta ${load ? [load, much].filter(Boolean).join(' × ') : setLine(top, units)}`
}
