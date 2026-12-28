'use client'

import { useTranslations } from 'next-intl'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { LoadInterface, LoadUnit, Range, WeightMode } from '@/packages/types/WorkoutInterface'
import { SelectField } from '@/packages/ui/Field'
import { editRange, fromGrams, mapRange, parseRange, toGrams } from '@/packages/utils/workout'
import { ParsedField } from './ParsedField'

const UNITS: LoadUnit[] = ['none', 'kg', 'pct_1rm', 'pct_bw', 'rpe', 'band', 'machine']
const LIMITS = { kg: [0, 1_000_000], pct_1rm: [1, 150], pct_bw: [1, 500], rpe: [1, 10], machine: [1, 100] } as const
const HALVES = ['pct_1rm', 'pct_bw', 'rpe']

export const parseLoad = (unit: keyof typeof LIMITS, text: string, weight: UnitsInterface['weight']): Range | null => {
  const typed = parseRange(text)
  if (typed === null) return null
  const range = unit === 'kg' ? mapRange(typed, (n) => toGrams(n, weight)) : typed
  const all = typeof range === 'number' ? [range] : [range.min, range.max]
  const [min, max] = LIMITS[unit]
  return all.every((n) => n >= min && n <= max && Number.isInteger(HALVES.includes(unit) ? n * 2 : n)) ? range : null
}
export const editLoad = (load: LoadInterface, weight: UnitsInterface['weight']): string =>
  load.value === undefined ? '' : editRange(load.unit === 'kg' ? mapRange(load.value, (g) => fromGrams(g, weight)) : load.value)
export const startLoad = (unit: LoadUnit): LoadInterface | undefined =>
  unit === 'none' ? undefined : { unit, value: { kg: 20_000, pct_1rm: 70, pct_bw: 50, rpe: 7, band: 3, machine: 5 }[unit], ...(unit === 'kg' ? { mode: 'total' as const } : {}) }

export const LoadFields = ({ load, units, onLoad }: { load?: LoadInterface; units: UnitsInterface; onLoad: (load: LoadInterface | undefined) => void }) => {
  const t = useTranslations('builder.load')
  const unit = load?.unit ?? 'none'
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <SelectField label={t('title')} value={unit} onChange={(e) => onLoad(startLoad(e.target.value as LoadUnit))}>{UNITS.map((u) => <option key={u} value={u}>{u === 'kg' ? units.weight : t(`units.${u}`)}</option>)}</SelectField>
        {load && unit === 'band' && <SelectField label={t('band')} value={String(load.value)} onChange={(e) => onLoad({ unit: 'band', value: Number(e.target.value) })}>{([1, 2, 3, 4, 5] as const).map((n) => <option key={n} value={n}>{t(`bands.${n}`)}</option>)}</SelectField>}
        {load && unit !== 'band' && unit !== 'none' && <ParsedField key={unit} label={t('amount')} value={editLoad(load, units.weight)} parse={(text) => parseLoad(unit, text, units.weight)} onValue={(value) => { if (value !== undefined) onLoad({ ...load, value }) }} />}
      </div>
      {load && unit === 'kg' && <SelectField label={t('mode')} value={load.mode ?? 'total'} onChange={(e) => onLoad({ ...load, mode: e.target.value as WeightMode })}>{(['total', 'per_hand', 'added', 'assisted'] as const).map((m) => <option key={m} value={m}>{t(`modes.${m}`)}</option>)}</SelectField>}
    </>
  )
}
