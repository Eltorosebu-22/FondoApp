import type { BlockInterface, ItemInterface } from '../types/WorkoutInterface.ts'
import { distanceText, durationText, rangeText } from './workout.ts'

const SHOWN = 3
const turns = (n: number) => `${n} ${n === 1 ? 'ronda' : 'rondas'}`
const tight = (text: string) => text.replaceAll(' a ', '-')
// '5×5', '3×8-10', '4 rondas de 500 m'. Sin carga ni descanso: eso va en el detalle.
const shortAmount = (item: ItemInterface, rounds?: number): string => {
  const sets = item.set_list ? String(item.set_list.length) : item.sets === undefined ? '' : tight(rangeText(item.sets))
  const reps = item.reps === undefined ? '' : typeof item.reps === 'string' ? item.reps : tight(rangeText(item.reps))
  const amount = item.duration_ms !== undefined ? rangeText(item.duration_ms, durationText)
    : item.distance_m !== undefined ? rangeText(item.distance_m, (m) => distanceText(m))
      : item.calories !== undefined ? `${rangeText(item.calories)} cal` : ''
  if (sets) return item.set_list || !(reps || amount) ? `${sets} series` : `${sets}×${reps || amount}`
  const much = reps ? `${reps} reps` : amount
  return rounds ? [turns(rounds), much].filter(Boolean).join(' de ') : much
}
const frame = ({ name, base_type, parameters: p }: BlockInterface, alone: boolean): string => {
  const time = p?.time_cap_ms ? durationText(p.time_cap_ms) : ''
  if (base_type === 'amrap') return [/amrap/i.test(name) ? '' : 'AMRAP', time].filter(Boolean).join(' ')
  return alone || !p?.rounds ? '' : turns(p.rounds)
}

// Un bloque en una línea: 'Fuerza' + 'Sentadilla 5×5, Peso muerto 3×8' y cuántos ejercicios faltan.
export const blockLine = (block: BlockInterface, names: Record<string, string>, unknown: string) => {
  const alone = block.items.length === 1
  // Si solo falta uno, se muestra: ocupa lo mismo que «+1 más».
  const shown = block.items.length <= SHOWN + 1 ? block.items : block.items.slice(0, SHOWN)
  const extra = frame(block, alone)
  return {
    label: extra ? `${block.name}, ${extra}` : block.name,
    text: shown.map((i) => [names[i.exercise_id ?? ''] ?? unknown, shortAmount(i, alone ? block.parameters?.rounds : undefined)].filter(Boolean).join(' ')).join(', '),
    more: block.items.length - shown.length,
  }
}
