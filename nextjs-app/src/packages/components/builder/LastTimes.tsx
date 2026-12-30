'use client'

import { useTranslations } from 'next-intl'
import type { LastTimeInterface } from '@/packages/types/LastResultsInterface'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { LoadInterface } from '@/packages/types/WorkoutInterface'
import { Button } from '@/packages/ui/Button'
import { shortDay } from '@/packages/utils/dates'
import { heaviest, setLine, usedLoad } from '@/packages/utils/lastResults'
import { loadText } from '@/packages/utils/workout'

type Props = { name: string; times?: LastTimeInterface[]; units: UnitsInterface; onUse?: (load: LoadInterface) => void }
// Sus 3 últimas veces. "Usar" solo copia el dato: Afondo no sugiere cargas.
export const LastTimes = ({ name, times, units, onUse }: Props) => {
  const t = useTranslations('builder.last')
  if (!times) return null
  const top = heaviest(times.find((x) => x.sets.length)?.sets ?? [])
  const load = top?.load_g ? usedLoad(top) : null
  return (
    <section aria-label={t('title', { name })} className="rounded-field bg-surface px-4 py-3">
      <h3 className="text-[16px] leading-6 font-bold">{t('title', { name })}</h3>
      {!times.length && <p className="text-mute">{t('never')}</p>}
      <ul>{times.map((x, i) => <li key={i} className="border-t border-edge/30 py-2 first:border-t-0"><strong className="block text-[14px] leading-5">{shortDay(x.day)}</strong><span className="break-words">{x.sets.length ? x.sets.map((s) => setLine(s, units)).filter(Boolean).join(' · ') : t('noSets')}</span></li>)}</ul>
      {load && onUse && <Button small tone="outline" className="mt-1" onClick={() => onUse(load)}>{t('use', { load: loadText(load, units.weight) })}</Button>}
    </section>
  )
}
