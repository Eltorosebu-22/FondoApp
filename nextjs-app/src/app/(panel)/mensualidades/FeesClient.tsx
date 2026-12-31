'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useFeesStore } from '@/packages/hooks/useStore/useFeesStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { FeeAthleteInterface, FeesInterface } from '@/packages/types/FeesInterface'
import { ButtonLink } from '@/packages/ui/Button'
import { Chips, SearchField } from '@/packages/ui/Field'
import { Avatar, Badge, EmptyState, PageHeader } from '@/packages/ui/Layout'
import { SidePanel } from '@/packages/ui/SidePanel'
import { Stat } from '@/packages/ui/Stat'
import { monthYear } from '@/packages/utils/dates'
import { feeState, SOON_DAYS, type FeeStatus } from '@/packages/utils/fees'
import { matches, money } from '@/packages/utils/text'
import { AthleteFee } from './components/AthleteFee'
import { TONES, useFeeText } from './components/useFeeText'

const ORDER: FeeStatus[] = ['due', 'soon', 'ok', 'settled', 'class', 'none']
const FILTERS = ['all', 'due', 'soon'] as const
const GRID = 'sm:grid sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,150px)] sm:items-center sm:gap-4'

export const FeesClient = ({ initial }: { initial: FeesInterface }) => {
  const t = useTranslations('fees')
  const common = useTranslations('common')
  const { hasPlan } = useSessionStore()
  const store = useFeesStore(initial)
  const { today, athletes, received } = store.data
  const text = useFeeText(today)
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all')
  const [query, setQuery] = useState('')
  const [pickedId, setPickedId] = useState<string | null>(null)
  const rows = athletes.map((a) => ({ ...a, ...feeState(a.fee, today) }))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.name.localeCompare(b.name, 'es'))
  const only = (status: FeeStatus) => rows.filter((r) => r.status === status)
  const sum = (list: { owed: number }[]) => money(list.reduce((total, r) => total + r.owed, 0))
  const shown = rows.filter((r) => (filter === 'all' || r.status === filter) && matches(r.name, query))
  const picked = athletes.find((a) => a.id === pickedId)
  const pick = (a: FeeAthleteInterface) => { setPickedId(a.id); void store.startHistory(a.id) }

  return (
    <>
      <PageHeader title={t('title')} note={t('note')} actions={!hasPlan && <ButtonLink href="/plan">{common('plan.see')}</ButtonLink>} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label={t('received', { month: monthYear(today).split(' ')[0] })} value={money(received.total)} note={t('payments', { count: received.count })} />
        <Stat label={t('status.soon')} value={sum(only('soon'))} note={t('soonNote', { count: only('soon').length, days: SOON_DAYS })} />
        <Stat label={t('owing')} value={sum(only('due'))} note={t('dueNote', { count: only('due').length })} />
      </div>
      {!athletes.length ? <EmptyState title={t('empty.title')} text={t('empty.text')} action={<ButtonLink href="/atletas">{t('empty.go')}</ButtonLink>} /> : (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <SearchField label={t('search')} value={query} onSearch={setQuery} />
            <Chips label={t('columns.status')} value={filter} onPick={setFilter} options={FILTERS.map((f) => ({ value: f, label: f === 'all' ? `${common('all')} ${rows.length}` : `${t(f === 'due' ? 'owing' : 'status.soon')} ${only(f).length}` }))} />
          </div>
          <div className={picked ? 'grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]' : ''}>
            <section className="overflow-hidden rounded-card border border-surface bg-bg">
              <div aria-hidden="true" className={`hidden bg-soft px-6 py-3 font-semibold text-mute ${GRID}`}><span>{t('columns.athlete')}</span><span>{t('columns.amount')}</span><span>{t('columns.next')}</span><span>{t('columns.status')}</span></div>
              <ul>
                {shown.map((r) => (
                  <li key={r.id} className="border-t border-surface first:border-t-0">
                    <button type="button" aria-pressed={r.id === pickedId} onClick={() => pick(r)} className={`flex min-h-16 w-full flex-col gap-1 px-5 py-3 text-left sm:px-6 sm:py-2 ${GRID} ${r.id === pickedId ? 'bg-soft shadow-[inset_4px_0_0_var(--link)]' : 'hover:bg-soft'}`}>
                      <span className="flex min-w-0 items-center gap-3"><Avatar name={r.name} size={36} /><span className="min-w-0"><strong className="block truncate">{r.name}</strong>{r.isFrozen && <span className="block text-[14px] leading-5 text-mute">{t('frozen')}</span>}</span></span>
                      <span>{text.amount(r.fee)}</span>
                      <span>{text.when(r.fee)}{r.fee && r.times > 1 && <span className="block text-[14px] leading-5">{text.owes(r.fee)}</span>}</span>
                      <span><Badge tone={TONES[r.status]}>{t(`status.${r.status}`)}</Badge></span>
                    </button>
                  </li>
                ))}
                {!shown.length && <li className="p-10 text-center text-mute">{t('emptyFilter')}</li>}
              </ul>
            </section>
            {picked && <SidePanel title={picked.name} onClose={() => setPickedId(null)}><AthleteFee key={picked.id} athlete={picked} store={store} canEdit={hasPlan} onClose={() => setPickedId(null)} /></SidePanel>}
          </div>
          <p className="text-[14px] leading-5 text-mute">{t('footnote')}</p>
        </>
      )}
    </>
  )
}
