'use client'

import { useTranslations } from 'next-intl'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { ItemInterface } from '@/packages/types/WorkoutInterface'
import { Chips } from '@/packages/ui/Field'
import { amountText, parseAmount } from '@/packages/utils/prescription'
import { mapRange, PACE_KM } from '@/packages/utils/workout'
import { ParsedField } from './ParsedField'

const CHOICES = ['free', 'easy', 'medium', 'hard', 'exact'] as const
const UNITS = ['km', '500m', 'mi'] as const
type Unit = (typeof UNITS)[number]
type Pace = Pick<ItemInterface, 'pace_effort' | 'pace_ms_per_km' | 'pace_unit'>
// Lo que escribe va en su unidad; se guarda por km.
const parse = (unit: Unit, text: string) => {
  const typed = parseAmount('time', text)
  if (typed === null || typeof typed === 'string') return null
  const pace = mapRange(typed, (ms) => Math.round(ms / PACE_KM[unit]))
  return (typeof pace === 'number' ? [pace] : [pace.min, pace.max]).every((n) => n >= 60_000 && n <= 3_600_000) ? pace : null
}

// Suave, medio, fuerte o el exacto: uno u otro, nunca los dos.
export const PaceField = ({ item, distance, onPace }: { item: ItemInterface; distance: UnitsInterface['distance']; onPace: (pace: Pace) => void }) => {
  const t = useTranslations('builder.item')
  const exact = item.pace_ms_per_km
  const unit: Unit = item.pace_unit ?? 'km'
  const choice = exact !== undefined ? 'exact' : item.pace_effort ?? 'free'
  const setExact = (pace: Pace['pace_ms_per_km'], next: Unit) => onPace({ pace_effort: undefined, pace_ms_per_km: pace, pace_unit: next === 'km' ? undefined : next })
  const pick = (next: (typeof CHOICES)[number]) => {
    if (next === 'exact') setExact(exact ?? 330_000, exact === undefined ? distance : unit)
    else onPace({ pace_effort: next === 'free' ? undefined : next, pace_ms_per_km: undefined, pace_unit: undefined })
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[14px] leading-5 font-semibold">{t('pace')}</p>
      <Chips label={t('pace')} value={choice} onPick={pick} options={CHOICES.map((k) => ({ value: k, label: t(`paces.${k}`) }))} />
      {exact !== undefined && <>
        <Chips label={t('paceUnit')} tone="night" value={unit} onPick={(next) => setExact(exact, next)} options={UNITS.map((k) => ({ value: k, label: t(`paceUnits.${k}`) }))} />
        <ParsedField key={unit} label={t('paceExact')} hint={t(`paceHints.${unit}`)} value={amountText({ key: '', type: 'cardio', duration_ms: mapRange(exact, (ms) => ms * PACE_KM[unit]) })} parse={(text) => parse(unit, text)} onValue={(pace) => { if (pace !== undefined) setExact(pace, unit) }} />
      </>}
    </div>
  )
}
