import type { MaxInterface } from '@/packages/types/AthleteDetailInterface'
import { dayMonth } from '@/packages/utils/dates'
import { weightText, type WeightUnit } from '@/packages/utils/workout'

const [W, H, X, TOP, BOTTOM] = [640, 210, 48, 40, 160]

export const MaxChart = ({ points: all, unit }: { points: MaxInterface[]; unit: WeightUnit }) => {
  const points = all.slice(-8)
  if (points.length < 2) return null
  const values = points.map((p) => p.grams)
  const [low, high] = [Math.min(...values), Math.max(...values)]
  const at = points.map((p, i) => ({ ...p, x: X + (i * (W - X * 2)) / (points.length - 1), y: BOTTOM - ((p.grams - low) / (high - low || 1)) * (BOTTOM - TOP) }))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="my-3 w-full" role="img" aria-label={points.map((p) => `${dayMonth(p.day)}: ${weightText(p.grams, unit)}`).join(', ')}>
      <path d={at.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join('')} fill="none" stroke="var(--primary)" strokeWidth="4" strokeLinejoin="round" />
      {at.map((p) => <g key={p.id}><circle cx={p.x} cy={p.y} r="6" fill="var(--primary)" stroke="var(--bg)" strokeWidth="2" /><text x={p.x} y={p.y - 14} textAnchor="middle" fontSize="15" fontWeight="700" fill="currentColor">{weightText(p.grams, unit)}</text><text x={p.x} y={H - 14} textAnchor="middle" fontSize="14" fill="var(--mute)">{dayMonth(p.day)}</text></g>)}
    </svg>
  )
}
