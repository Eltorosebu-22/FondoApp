'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useAthleteStore } from '@/packages/hooks/useStore/useAthleteStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { AthleteProfileInterface } from '@/packages/types/AthleteDetailInterface'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { ConfirmDialog } from '@/packages/ui/Dialog'
import { Avatar, Badge } from '@/packages/ui/Layout'
import { NavIcon } from '@/packages/ui/NavIcon'
import { Tabs } from '@/packages/ui/Tabs'
import { dayOf, monthYear } from '@/packages/utils/dates'

export const AthleteHeader = ({ initial }: { initial: AthleteProfileInterface }) => {
  const t = useTranslations('athlete')
  const { session, timezone, hasPlan } = useSessionStore()
  const { athlete, isBusy, startEnd, startUnfreeze } = useAthleteStore(initial)
  const [ending, setEnding] = useState(false)
  const base = `/atletas/${athlete.userId}`
  const frozen = athlete.status === 'frozen'
  const hasSeat = session !== null && session.athletes < session.plan.maxAthletes
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label={t('path')} className="flex gap-2 text-mute"><Link href="/atletas" className="font-semibold text-link underline-offset-4 hover:underline">{t('list')}</Link><span aria-hidden="true">/</span><span>{athlete.name}</span></nav>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={athlete.name} size={64} />
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-[28px] leading-8 lg:text-[34px] lg:leading-[37px]">{athlete.name}</h1>
          <p className="flex flex-wrap items-center gap-2 pt-1 text-mute">{t('since', { date: monthYear(dayOf(athlete.since, timezone)) })}{frozen && <Badge tone="off">{t('frozen')}</Badge>}</p>
        </div>
        {athlete.whatsapp && <a href={`https://wa.me/${athlete.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center gap-2.5 rounded-full border-2 border-link bg-bg px-5 text-[17px] font-bold text-link hover:bg-outline-over active:bg-outline-down"><NavIcon name="chat" accent="var(--bg)" size={20} />WhatsApp</a>}
        {!frozen && hasPlan && <ButtonLink icon="plus" href={`${base}/entrenamientos?agregar=1`}>{t('add')}</ButtonLink>}
        <Button tone="quiet" onClick={() => setEnding(true)}>{t('end.open')}</Button>
      </div>
      {frozen && (
        <div className="flex flex-wrap items-center gap-4 rounded-card bg-warn px-6 py-4 text-warn-ink">
          <p className="flex-1 basis-64">{t('frozenText')}</p>
          {hasSeat && <Button tone="outline" busy={isBusy('unfreeze')} onClick={startUnfreeze}>{t('unfreeze')}</Button>}
        </div>
      )}
      <Tabs label={t('sections')} tabs={[{ href: base, label: t('tabs.summary') }, { href: `${base}/entrenamientos`, label: t('tabs.workouts') }, { href: `${base}/resultados`, label: t('tabs.results') }, { href: `${base}/progreso`, label: t('tabs.progress') }]} />
      <ConfirmDialog open={ending} onClose={() => setEnding(false)} busy={isBusy('end')} title={t('end.title', { name: athlete.name })} confirm={t('end.confirm')} onConfirm={startEnd}
        text={<ul className="flex list-disc flex-col gap-1.5 pl-5"><li>{t('end.workouts', { count: athlete.upcoming })}</li><li>{t('end.results')}</li><li>{t('end.keeps')}</li><li>{t('end.seat')}</li></ul>} />
    </div>
  )
}
