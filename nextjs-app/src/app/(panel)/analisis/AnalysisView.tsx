'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { Discipline } from '@/packages/constants/disciplines'
import type { AnalysisView as Data } from '@/packages/supabase/services/apiAnalysis'
import { ButtonLink } from '@/packages/ui/Button'
import { Card, EmptyState, Meter, PageHeader } from '@/packages/ui/Layout'
import { Stat } from '@/packages/ui/Stat'
import { useAttentionText } from '../atletas/components/useAttentionText'
import { dayMonth, relativeDay } from '@/packages/utils/dates'
import { percent } from '@/packages/utils/text'
import { SortTable, type Column } from './SortTable'
import { WeeksChart } from './WeeksChart'

const TABS = ['general', 'athletes', 'workouts'] as const
type Tab = (typeof TABS)[number]
export const AnalysisView = ({ data, weeks }: { data: Data; weeks: 4 | 12 }) => {
  const t = useTranslations('analysis')
  const common = useTranslations('common.disciplines')
  const attention = useAttentionText()
  const [tab, setTab] = useState<Tab>('general')
  const { assigned, completed, previous, today, names } = data
  const rate = percent(completed, assigned)
  const change = previous?.assigned ? rate - percent(previous.completed, previous.assigned) : null
  const people = data.athletes.filter((a) => names[a.athlete_user_id])
  const needing = people.filter((a) => a.attention.length)
  const doneTotal = data.disciplines.reduce((sum, d) => sum + d.completed, 0)
  const effort = (n: number | null) => (n === null ? t('noData') : t('ofTen', { n: String(Math.round(n * 10) / 10) }))
  const progress = (part: number, total: number) => <span className="flex items-center gap-3"><Meter value={percent(part, total)} label={t('rate')} className="w-16 shrink-0 sm:w-24" /><span className="tabular-nums">{total ? `${percent(part, total)}%` : t('noData')}</span></span>

  const athleteColumns: Column<Data['athletes'][number]>[] = [
    { key: 'name', label: t('athlete'), sort: (a) => names[a.athlete_user_id], cell: (a) => <><Link href={`/atletas/${a.athlete_user_id}`} className="font-bold underline-offset-4 hover:underline">{names[a.athlete_user_id]}</Link>{a.attention[0] && <span className="block text-[14px] text-warn-ink">{attention(a.attention[0])}</span>}</> },
    { key: 'rate', label: t('rate'), sort: (a) => (a.assigned ? a.completed / a.assigned : -1), cell: (a) => progress(a.completed, a.assigned) },
    { key: 'done', label: t('done'), sort: (a) => a.completed, cell: (a) => t('of', { done: a.completed, total: a.assigned }) },
    { key: 'effort', label: t('effort'), sort: (a) => a.effort ?? -1, cell: (a) => effort(a.effort) },
    { key: 'last', label: t('last'), sort: (a) => a.last_done ?? '', cell: (a) => (a.last_done ? relativeDay(a.last_done, today) : t('never')) },
  ]
  const workoutColumns: Column<Data['workouts'][number]>[] = [
    { key: 'title', label: t('workout'), sort: (w) => w.title, cell: (w) => <strong>{w.title}</strong> },
    { key: 'rate', label: t('finish'), sort: (w) => (w.assigned ? w.completed / w.assigned : -1), cell: (w) => progress(w.completed, w.assigned) },
    { key: 'done', label: t('done'), sort: (w) => w.completed, cell: (w) => t('of', { done: w.completed, total: w.assigned }) },
    { key: 'effort', label: t('effort'), sort: (w) => w.effort ?? -1, cell: (w) => effort(w.effort) },
    { key: 'time', label: t('time'), sort: (w) => w.actual_min ?? -1, cell: (w) => (w.actual_min === null ? t('noData') : w.planned_min ? t('minutes', { real: Math.round(w.actual_min), planned: w.planned_min }) : `${Math.round(w.actual_min)} min`) },
  ]
  return (
    <>
      <PageHeader title={t('title')} note={t('range', { from: dayMonth(data.from), to: dayMonth(data.to) })} actions={
        <nav aria-label={t('period')} className="flex gap-2">{([4, 12] as const).map((n) => <Link key={n} href={`/analisis?semanas=${n}`} aria-current={n === weeks ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-full px-[18px] text-[14px] font-bold ${n === weeks ? 'bg-primary text-on-primary' : 'bg-surface'}`}>{t('weeks', { n })}</Link>)}</nav>
      } />
      {!assigned && !completed ? <EmptyState title={t('empty')} text={t('emptyText')} action={<ButtonLink href="/calendario">{t('goCalendar')}</ButtonLink>} /> : (
        <>
          <div role="group" aria-label={t('sections')} className="flex gap-1 overflow-x-auto border-b border-surface">{TABS.map((k) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`min-h-12 border-b-[3px] px-4 font-bold whitespace-nowrap focus-visible:-outline-offset-3 ${tab === k ? 'border-link text-link' : 'border-transparent text-mute hover:text-ink'}`}>{t(`tabs.${k}`)}</button>)}</div>
          {tab === 'general' && <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label={t('rate')} value={assigned ? `${rate}%` : t('noData')} note={change === null ? undefined : change === 0 ? t('same') : t(change > 0 ? 'up' : 'down', { n: Math.abs(change) })} />
            <Stat label={t('doneTitle')} value={String(completed)} note={t('assignedNote', { count: assigned })} />
            <Stat label={t('effortTitle')} value={effort(data.effort)} note={t('effortNote')} />
            <Stat label={t('attention')} value={String(needing.length)} note={t('attentionNote', { count: people.length })} />
          </div>
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <WeeksChart weeks={data.weeks} />
            <Card title={t('types')} note={t('typesNote')}>
              {!doneTotal ? <p className="text-mute">{t('noDone')}</p> : <ul className="flex flex-col gap-4 pt-1">{[...data.disciplines].sort((a, b) => b.completed - a.completed).map((d) => <li key={d.code}><span className="flex justify-between pb-1.5"><span>{common(d.code as Discipline)}</span><strong className="tabular-nums">{d.completed}</strong></span><Meter value={percent(d.completed, doneTotal)} label={common(d.code as Discipline)} /></li>)}</ul>}
            </Card>
          </div>
          </>}
          {tab === 'athletes' && <Card><SortTable rows={people} columns={athleteColumns} rowKey={(a) => a.athlete_user_id} initial="rate" /></Card>}
          {tab === 'workouts' && <Card><SortTable rows={data.workouts} columns={workoutColumns} rowKey={(w) => w.workout_id} initial="rate" /></Card>}
        </>
      )}
    </>
  )
}
