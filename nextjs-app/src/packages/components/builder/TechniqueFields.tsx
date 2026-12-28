'use client'

import { useTranslations } from 'next-intl'
import type { TechniqueInterface } from '@/packages/types/WorkoutInterface'
import { SelectField } from '@/packages/ui/Field'
import { Stepper } from '@/packages/ui/Stepper'

type Kind = TechniqueInterface['type']
const START: Record<Kind, TechniqueInterface> = {
  straight: { type: 'straight' },
  cluster: { type: 'cluster', groups: 3, reps: 2, pause_ms: 20_000 },
  drop_set: { type: 'drop_set', drops: 2, drop_pct: 20 },
  rest_pause: { type: 'rest_pause', pauses: 2, pause_ms: 15_000 },
  myo_reps: { type: 'myo_reps', mini_sets: 4, reps: 5, pause_ms: 10_000 },
}
const LIMITS = { groups: [2, 20, 1], reps: [1, 50, 1], pause_ms: [5000, 300_000, 5000], drops: [1, 10, 1], drop_pct: [5, 90, 5], pauses: [1, 10, 1], mini_sets: [1, 20, 1] } as const
type Field = keyof typeof LIMITS

export const TechniqueFields = ({ value, onTechnique }: { value?: TechniqueInterface; onTechnique: (value: TechniqueInterface | undefined) => void }) => {
  const t = useTranslations('builder.technique')
  const now = value ?? START.straight
  const fields = Object.entries(now).filter(([key]) => key !== 'type') as [Field, number][]
  return (
    <>
      <SelectField label={t('title')} hint={t(`texts.${now.type}`)} value={now.type} onChange={(e) => onTechnique(e.target.value === 'straight' ? undefined : START[e.target.value as Kind])}>{(Object.keys(START) as Kind[]).map((k) => <option key={k} value={k}>{t(`types.${k}`)}</option>)}</SelectField>
      {fields.length > 0 && <div className="grid gap-3 sm:grid-cols-2">{fields.map(([key, n]) => { const [min, max, step] = LIMITS[key]; return <Stepper key={key} label={t(`fields.${key}`)} value={n} min={min} max={max} step={step} text={key === 'pause_ms' ? `${n / 1000} s` : key === 'drop_pct' ? `${n}%` : String(n)} onStep={(next) => onTechnique({ ...now, [key]: next } as TechniqueInterface)} /> })}</div>}
    </>
  )
}
