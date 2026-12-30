'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { AiText } from '@/packages/components/builder/AiText'
import { useAiDraftStore } from '@/packages/hooks/useStore/useAiDraftStore'
import type { DisciplineInterface } from '@/packages/types/WorkoutInterface'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { SelectField } from '@/packages/ui/Field'
import { Card, EmptyState, Meter, PageHeader } from '@/packages/ui/Layout'
import { Note } from '@/packages/ui/Note'
import { dayMonth } from '@/packages/utils/dates'
import { percent } from '@/packages/utils/text'

type Props = { hasRoom: boolean; weightUnit: 'kg' | 'lb'; types: DisciplineInterface[]; names: Record<string, string> }
const HELP = ['sets', 'load', 'rest', 'blocks'] as const

// Primero el texto y después la rutina: si la IA falla, no queda una rutina vacía.
export const AiWorkoutClient = ({ hasRoom, weightUnit, types, names }: Props) => {
  const t = useTranslations('builder.ai')
  const builder = useTranslations('builder')
  const store = useAiDraftStore(true)
  const { usage, text, blocked, isDrafting, canDraft, startCreateWorkout } = store
  const [type, setType] = useState(types[0]?.code ?? 'strength')
  // Con texto escrito nunca se tapa: el último uso pudo fallar.
  const isClosed = !hasRoom || (blocked !== '' && !text)
  return (
    <>
      <nav aria-label={builder('path')} className="flex gap-2 text-mute"><Link href="/rutinas" className="font-semibold text-link underline-offset-4 hover:underline">{builder('list')}</Link><span aria-hidden="true">/</span><span>{t('title')}</span></nav>
      <PageHeader title={t('title')} note={t('text')} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {isClosed
          ? <EmptyState title={hasRoom ? blocked : t('noRoom')} text={hasRoom && usage?.is_available ? t('byHand') : undefined} action={<div className="flex flex-wrap justify-center gap-3">{hasRoom && <ButtonLink href="/rutinas">{t('manual')}</ButtonLink>}<ButtonLink tone="outline" href="/plan">{t('plans')}</ButtonLink></div>} />
          : (
            <Card>
              <div className="flex flex-col gap-4">
                <AiText store={store} />
                {blocked && <Note tone="warn">{blocked}</Note>}
                <div className="flex flex-wrap items-end justify-between gap-4 border-t border-surface pt-4">
                  <div className="w-full sm:w-[220px]"><SelectField label={t('type')} value={type} disabled={isDrafting} onChange={(e) => setType(e.target.value)}>{types.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}</SelectField></div>
                  <Button className="w-full sm:w-auto" busy={isDrafting} disabled={!canDraft} onClick={() => startCreateWorkout(weightUnit, type, names)}>{t(isDrafting ? 'working' : 'action')}</Button>
                </div>
              </div>
            </Card>
          )}
        <aside aria-label={t('help.label')} className="flex min-w-0 flex-col gap-4">
          {usage && usage.max > 0 && (
            <Card>
              <p className="flex justify-between gap-3 pb-3"><strong>{t('usage')}</strong><span className="text-mute tabular-nums">{t('used', { used: Math.min(usage.used, usage.max), max: usage.max })}</span></p>
              <Meter value={percent(usage.used, usage.max)} label={t('usage')} />
              <p className="pt-3 text-mute">{t('renews', { date: dayMonth(usage.renews_on) })}</p>
            </Card>
          )}
          {!isClosed && <Card title={t('help.title')}><dl>{HELP.map((key) => <div key={key} className="border-t border-surface py-3 last:pb-0"><dt className="font-bold">{t(`help.${key}`)}</dt><dd className="text-mute">{t(`help.${key}Text`)}</dd></div>)}</dl></Card>}
        </aside>
      </div>
    </>
  )
}
