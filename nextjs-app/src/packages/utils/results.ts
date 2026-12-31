import type { LogInterface, SetResultInterface } from '@/packages/types/AthleteDetailInterface'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { ItemInterface } from '@/packages/types/WorkoutInterface'
import { allItems, distanceText, durationText, itemText, weightText } from './workout'

const setText = (set: SetResultInterface, units: UnitsInterface): string => [
  set.reps !== null && `${set.reps} reps`,
  set.load_g !== null && weightText(set.load_g, units.weight),
  set.load_level !== null && `nivel ${set.load_level}`,
  set.distance_m !== null && distanceText(set.distance_m, units.distance),
  set.duration_ms !== null && durationText(set.duration_ms),
  set.calories !== null && `${set.calories} cal`,
].filter(Boolean).join(', ')

// Más o menos carga que la pedida. Solo cuando pidió kilos fijos.
const trendOf = (item: ItemInterface | undefined, sets: SetResultInterface[]): 'up' | 'down' | null => {
  if (item?.load?.unit !== 'kg' || typeof item.load.value !== 'number') return null
  const best = Math.max(0, ...sets.map((s) => s.load_g ?? 0))
  return !best || best === item.load.value ? null : best > item.load.value ? 'up' : 'down'
}

export interface ResultRow { key: string; exerciseId: string | null; name: string; asked: string; done: string[] | null; trend: 'up' | 'down' | null }

// Todo lo pedido, también lo que no hizo. done: null = no lo hizo; [] = lo marcó sin anotar series.
export const resultRows = (log: LogInterface, units: UnitsInterface): ResultRow[] => {
  const asked = log.asked ? allItems(log.asked.content) : []
  const keys = [...new Set([...asked.map((i) => i.key), ...log.items.map((i) => i.key)])]
  return keys.map((key) => {
    const item = asked.find((i) => i.key === key)
    const done = log.items.find((i) => i.key === key)
    const sets = log.sets.filter((s) => s.item_key === key)
    const lines = sets.map((s) => setText(s, units)).filter(Boolean)
    return {
      key, exerciseId: done?.exercise_id ?? item?.exercise_id ?? null, name: done?.name ?? log.asked?.names[item?.exercise_id ?? ''] ?? '', asked: item ? itemText(item, units.weight) : '',
      done: done ? lines : null, trend: trendOf(item, sets),
    }
  })
}
