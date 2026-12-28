'use client'

import { useTranslations } from 'next-intl'
import type { BaseType, FormatParameters } from '@/packages/types/WorkoutInterface'
import { Stepper } from '@/packages/ui/Stepper'
import { durationText } from '@/packages/utils/workout'

type Key = keyof FormatParameters
// Cada tipo acepta solo estos (training.valid_format_parameters). Tiempos en ms.
const FIELDS: Record<BaseType, Key[]> = { sets: [], free: [], amrap: ['time_cap_ms'], emom: ['interval_ms', 'rounds'], for_time: ['rounds', 'time_cap_ms'], intervals: ['rounds', 'work_ms', 'rest_ms'] }
const LIMITS: Partial<Record<Key, { min: number; max: number; step: number; start: number }>> = {
  time_cap_ms: { min: 60_000, max: 7_200_000, step: 60_000, start: 600_000 },
  interval_ms: { min: 15_000, max: 600_000, step: 15_000, start: 60_000 },
  work_ms: { min: 5_000, max: 1_800_000, step: 5_000, start: 30_000 },
  rest_ms: { min: 0, max: 1_800_000, step: 5_000, start: 15_000 },
  rounds: { min: 1, max: 100, step: 1, start: 5 },
}

export const FormatFields = ({ type, value, onFields }: { type: BaseType; value: FormatParameters; onFields: (value: FormatParameters) => void }) => {
  const t = useTranslations('builder.format')
  return FIELDS[type].map((key) => {
    const limit = LIMITS[key]!
    const now = value[key]
    return <Stepper key={key} label={t(key as 'rounds')} value={now ?? limit.min - limit.step} min={limit.min} max={limit.max} step={limit.step} text={now === undefined ? t('unset') : key === 'rounds' ? String(now) : durationText(now)} onStep={(n) => onFields({ ...value, [key]: now === undefined ? limit.start : n })} />
  })
}
