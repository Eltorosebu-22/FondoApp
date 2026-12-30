'use client'

import { useTranslations } from 'next-intl'
import type { ItemInterface } from '@/packages/types/WorkoutInterface'
import { Chips } from '@/packages/ui/Field'
import { amountText, parseAmount } from '@/packages/utils/prescription'
import { ParsedField } from './ParsedField'

const CHOICES = ['free', 'easy', 'medium', 'hard', 'exact'] as const
type Pace = Pick<ItemInterface, 'pace_effort' | 'pace_ms_per_km'>
const parse = (text: string) => { const v = parseAmount('time', text); return v !== null && typeof v !== 'string' && (typeof v === 'number' ? [v] : [v.min, v.max]).every((n) => n >= 60_000 && n <= 3_600_000) ? v : null }

// Suave, medio, fuerte o el exacto: uno u otro, nunca los dos.
export const PaceField = ({ item, onPace }: { item: ItemInterface; onPace: (pace: Pace) => void }) => {
  const t = useTranslations('builder.item')
  const exact = item.pace_ms_per_km
  const choice = exact !== undefined ? 'exact' : item.pace_effort ?? 'free'
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[14px] leading-5 font-semibold">{t('pace')}</p>
      <Chips label={t('pace')} value={choice} onPick={(k) => onPace({ pace_effort: k === 'free' || k === 'exact' ? undefined : k, pace_ms_per_km: k === 'exact' ? exact ?? 330_000 : undefined })} options={CHOICES.map((k) => ({ value: k, label: t(`paces.${k}`) }))} />
      {exact !== undefined && <ParsedField label={t('paceExact')} hint={t('paceHint')} value={amountText({ key: '', type: 'cardio', duration_ms: exact })} parse={parse} onValue={(pace) => { if (pace !== undefined) onPace({ pace_effort: undefined, pace_ms_per_km: pace }) }} />}
    </div>
  )
}
