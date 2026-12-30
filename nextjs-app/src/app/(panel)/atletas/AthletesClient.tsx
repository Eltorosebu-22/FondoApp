'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useRosterStore } from '@/packages/hooks/useStore/useRosterStore'
import { useWeekStore } from '@/packages/hooks/useStore/useWeekStore'
import type { AthleteInterface, RosterInterface } from '@/packages/types/RosterInterface'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { Chips, SearchField } from '@/packages/ui/Field'
import { Avatar, Badge, EmptyState, Meter, PageHeader } from '@/packages/ui/Layout'
import { relativeDay } from '@/packages/utils/dates'
import { matches, percent } from '@/packages/utils/text'
import { InviteDialog } from './components/InviteDialog'
import { OverLimit } from './components/OverLimit'
import { RequestCards } from './components/RequestCards'
import { useAttentionText } from './components/useAttentionText'
import { WeekPanel } from './components/WeekPanel'

const GRID = 'lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,.8fr)_minmax(0,.8fr)_minmax(0,1.2fr)_minmax(0,1.3fr)] lg:items-center lg:gap-4'
const TEST = {
  all: () => true,
  attention: (a: AthleteInterface) => a.status === 'active' && a.attention.length > 0,
  ok: (a: AthleteInterface) => a.status === 'active' && !a.attention.length,
  frozen: (a: AthleteInterface) => a.status === 'frozen',
}
type Filter = keyof typeof TEST

export const AthletesClient = ({ initial }: { initial: RosterInterface }) => {
  const t = useTranslations('roster')
  const common = useTranslations('common')
  const attentionText = useAttentionText()
  const { roster } = useRosterStore(initial)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [inviting, setInviting] = useState(false)
  const { athletes, seats, today } = roster
  const week = useWeekStore(today)
  const weekText = useTranslations('week')
  const active = athletes.filter((a) => a.status === 'active').length
  const rows = athletes.filter((a) => TEST[filter](a) && matches(a.name, query))
  const filters = (Object.keys(TEST) as Filter[]).filter((k) => k !== 'frozen' || athletes.some(TEST.frozen))
  const invite = seats.max
    ? <Button icon="plus" onClick={() => setInviting(true)}>{t('invite')}</Button>
    : <ButtonLink href="/plan">{common('plan.see')}</ButtonLink>

  return (
    <>
      <PageHeader title={t('title')} note={seats.max ? t('seats', { used: active, max: seats.max }) : common('plan.needed')} actions={athletes.length > 0 && invite} />
      <RequestCards initial={initial} />
      <OverLimit initial={initial} />
      <WeekPanel store={week} today={today} />
      <InviteDialog initial={initial} open={inviting} onClose={() => setInviting(false)} />
      {!athletes.length ? <EmptyState title={t('empty.title')} text={t('empty.text')} action={invite} /> : (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <SearchField label={t('searchLabel')} value={query} onSearch={setQuery} />
            <Chips label={t('columns.status')} value={filter} onPick={setFilter} options={filters.map((k) => ({ value: k, label: `${t(`filters.${k}`)} ${athletes.filter(TEST[k]).length}` }))} />
          </div>
          <section className="overflow-hidden rounded-card border border-surface bg-bg">
            <div aria-hidden="true" className={`hidden bg-soft py-3 pr-[164px] pl-6 font-semibold text-mute ${GRID}`}>
              <span>{t('columns.athlete')}</span><span>{t('columns.last')}</span><span>{t('columns.week')}</span><span>{t('columns.completion')}</span><span>{t('columns.status')}</span>
            </div>
            <ul>
              {rows.map((a) => (
                <li key={a.userId} className="flex flex-wrap items-center border-t border-surface first:border-t-0 lg:flex-nowrap">
                  <Link href={`/atletas/${a.userId}`} className={`flex min-h-16 min-w-0 flex-1 basis-full flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 hover:bg-soft lg:basis-0 lg:py-0 lg:pr-4 lg:pl-6 ${GRID}`}>
                    <span className="flex w-full items-center gap-3 lg:w-auto"><Avatar name={a.name} size={40} /><span className="min-w-0"><strong className="block truncate">{a.name}</strong>{a.discipline && <span className="block text-[14px] leading-5 text-mute">{a.discipline}</span>}</span></span>
                    <span><span className="text-mute lg:sr-only">{t('columns.last')}: </span>{a.lastDone ? relativeDay(a.lastDone, today) : t('never')}</span>
                    <span><span className="text-mute lg:sr-only">{t('columns.week')}: </span>{a.weekTotal ? t('week', { done: a.weekDone, total: a.weekTotal }) : t('noWeek')}</span>
                    <span className="flex items-center gap-3 tabular-nums">{a.assigned ? <><Meter label={t('columns.completion')} value={percent(a.completed, a.assigned)} className="w-[90px] lg:w-[52px] xl:w-[90px]" />{percent(a.completed, a.assigned)}%</> : <span className="text-mute">{t('noData')}</span>}</span>
                    <span>{a.status === 'frozen' ? <Badge tone="off">{t('frozen')}</Badge> : a.attention.length ? <Badge tone="warn">{attentionText(a.attention[0])}</Badge> : <Badge tone="ok">{t('ok')}</Badge>}</span>
                  </Link>
                  <Button small tone="text" aria-label={weekText('seeOf', { name: a.name })} onClick={() => week.startOpen({ id: a.userId, name: a.name })} className="mb-2 ml-2 shrink-0 lg:mr-4 lg:mb-0 lg:ml-0 lg:w-[132px]">{weekText('see')}</Button>
                </li>
              ))}
              {!rows.length && <li className="p-10 text-center text-mute">{t('emptyFilter')}</li>}
            </ul>
          </section>
          <p className="text-[14px] leading-5 text-mute">{t('completionHint')}</p>
        </>
      )}
    </>
  )
}
