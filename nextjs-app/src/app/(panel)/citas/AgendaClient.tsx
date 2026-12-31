'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useAgendaStore } from '@/packages/hooks/useStore/useAgendaStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { AgendaInterface, AppointmentInterface } from '@/packages/types/AppointmentInterface'
import { Button } from '@/packages/ui/Button'
import { Icon } from '@/packages/ui/Icon'
import { Avatar, HeaderActions, HeaderNote } from '@/packages/ui/Layout'
import { addDays, dayMonth, dayOf, longDay, timeOf } from '@/packages/utils/dates'
import { AppointmentDetail } from './components/AppointmentDetail'
import { AppointmentDialog, type Draft } from './components/AppointmentDialog'
import { WeekGrid } from './components/WeekGrid'

export const AgendaClient = ({ initial }: { initial: AgendaInterface }) => {
  const t = useTranslations('appointments')
  const { hasPlan } = useSessionStore()
  const store = useAgendaStore(initial)
  const { agenda, isBusy, notify, startRespond, startRespondMove } = store
  const { from, today, now, timezone, requests, moves, athletes } = agenda
  const [selected, setSelected] = useState<AppointmentInterface | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const canAdd = hasPlan && athletes.length > 0
  const open = (day: string, minutes: number) => {
    if (!canAdd) return
    if (day < today) return notify(t('past'))
    setSelected(null)
    setDraft({ id: crypto.randomUUID(), day, minutes, appointment: null })
  }
  const at = (instant: string) => `${longDay(dayOf(instant, timezone))}, ${timeOf(instant, timezone)}`
  const when = (a: AppointmentInterface) => at(a.startsAt)
  const link = 'inline-flex size-12 items-center justify-center rounded-full bg-surface text-link hover:bg-surface-over active:bg-surface-down'
  return (
    <>
      <HeaderNote>{t('week', { from: dayMonth(from), to: dayMonth(addDays(from, 6)) })}</HeaderNote>
      <HeaderActions>
        <Link href={`/citas?semana=${addDays(from, -7)}`} aria-label={t('before')} title={t('before')} className={link}><Icon name="left" /></Link>
        <Link href={`/citas?semana=${addDays(from, 7)}`} aria-label={t('after')} title={t('after')} className={link}><Icon name="right" /></Link>
        {canAdd && <Button icon="plus" onClick={() => open(today >= from && today <= addDays(from, 6) ? today : from < today ? today : from, 540)}>{t('new')}</Button>}
      </HeaderActions>
      {!athletes.length && <p className="text-mute">{t('noAthletes')} <Link href="/atletas" className="font-semibold text-link underline underline-offset-4">{t('invite')}</Link></p>}
      {requests.map((r) => (
        <section key={r.id} className="flex flex-wrap items-center gap-3 rounded-card bg-note px-5 py-3.5">
          <Avatar name={r.name || t('someone')} />
          <div className="min-w-0 flex-1 basis-60"><strong>{t('asks', { name: r.name || t('someone'), title: r.title })}</strong><p>{when(r)}, {r.place ?? t('kinds.video')}</p></div>
          {hasPlan && <><Button tone="text" className="text-ink!" busy={isBusy(r.id)} onClick={() => startRespond(r.id, false)}>{t('decline')}</Button><Button tone="night" busy={isBusy(r.id)} onClick={() => startRespond(r.id, true)}>{t('accept')}</Button></>}
        </section>
      ))}
      {moves.map((m) => m.move && (
        <section key={`${m.id}-${m.move.startsAt}`} className="flex flex-wrap items-center gap-3 rounded-card bg-note px-5 py-3.5">
          <Avatar name={m.name || t('someone')} />
          <div className="min-w-0 flex-1 basis-60"><strong>{t('asksMove', { name: m.name || t('someone') })}</strong><p>{t('moveFrom', { from: when(m) })}</p><p>{t('moveTo', { to: at(m.move.startsAt), place: m.move.place ?? t('kinds.video') })}</p></div>
          {hasPlan && <><Button tone="text" className="text-ink!" busy={isBusy(m.id)} onClick={() => startRespondMove(m.id, m.move!.startsAt, false)}>{t('keepTime')}</Button><Button tone="night" busy={isBusy(m.id)} onClick={() => startRespondMove(m.id, m.move!.startsAt, true)}>{t('acceptMove')}</Button></>}
        </section>
      ))}
      <WeekGrid agenda={agenda} onOpen={open} onSelect={setSelected} />
      {selected && !draft && <AppointmentDetail appointment={selected} when={when(selected)} isPast={selected.startsAt <= now} canEdit={hasPlan} store={store} onClose={() => setSelected(null)} onChange={() => setDraft({ id: selected.id, day: dayOf(selected.startsAt, timezone), minutes: 0, appointment: selected })} />}
      {draft && <AppointmentDialog draft={draft} store={store} onClose={() => { setDraft(null); setSelected(null) }} />}
    </>
  )
}
