'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { ItemInterface } from '@/packages/types/WorkoutInterface'
import { Chips, SelectField } from '@/packages/ui/Field'

type Tempo = NonNullable<ItemInterface['tempo']>
const PRESETS: Record<'slow' | 'pause' | 'explosive', Tempo> = { slow: [4, 0, 1, 0], pause: [3, 1, 'X', 0], explosive: [2, 0, 'X', 0] }
type Choice = 'normal' | keyof typeof PRESETS | 'own'
const CHOICES: Choice[] = ['normal', 'slow', 'pause', 'explosive', 'own']
const SECONDS = [0, 1, 2, 3, 4, 5, 6, 8, 10]

export const TempoField = ({ value, onTempo }: { value?: Tempo; onTempo: (tempo?: Tempo) => void }) => {
  const t = useTranslations('builder.item')
  const preset = (Object.keys(PRESETS) as (keyof typeof PRESETS)[]).find((k) => value && PRESETS[k].every((x, i) => x === value[i]))
  const [isOwn, setIsOwn] = useState(Boolean(value && !preset))
  const choice: Choice = isOwn ? 'own' : !value ? 'normal' : preset ?? 'own'
  const pick = (next: Choice) => {
    setIsOwn(next === 'own')
    if (next === 'own') onTempo(value ?? [3, 0, 1, 0])
    else onTempo(next === 'normal' ? undefined : PRESETS[next])
  }
  // "Baja en 3 s, pausa 1 s, sube rápido"
  const text = value && [
    value[0] !== 0 && (value[0] === 'X' ? t('tempoSay.downFast') : t('tempoSay.down', { n: value[0] })), value[1] !== 0 && t('tempoSay.hold', { n: value[1] }),
    value[2] !== 0 && (value[2] === 'X' ? t('tempoSay.upFast') : t('tempoSay.up', { n: value[2] })), value[3] !== 0 && t('tempoSay.top', { n: value[3] }),
  ].filter(Boolean).join(', ')
  return (
    <div role="group" aria-label={t('tempo')} className="flex flex-col gap-2">
      <p className="text-[14px] leading-5 font-semibold">{t('tempo')}</p>
      <Chips label={t('tempo')} value={choice} onPick={pick} options={CHOICES.map((k) => ({ value: k, label: t(`tempos.${k}`) }))} />
      {choice === 'own' && value && <div className="grid grid-cols-4 gap-2">
        {([0, 1, 2, 3] as const).map((i) => <SelectField key={i} label={t(`tempoParts.${i}`)} value={String(value[i])} onChange={(e) => onTempo(value.map((x, at) => (at !== i ? x : e.target.value === 'X' ? 'X' : Number(e.target.value))))}>{(typeof value[i] === 'number' && !SECONDS.includes(value[i]) ? [...SECONDS, value[i]] : SECONDS).map((n) => <option key={n}>{n}</option>)}<option>X</option></SelectField>)}
      </div>}
      {text && <p className="text-[14px] leading-5 text-mute">{text}</p>}
    </div>
  )
}
