'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useAgendaStore } from '@/packages/hooks/useStore/useAgendaStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { AgendaInterface, AppointmentInterface } from '@/packages/types/AppointmentInterface'
import { Button } from '@/packages/ui/Button'
import { addDays, dayMonth, dayOf, longDay, timeOf } from '@/packages/utils/dates'
import { AppointmentDetail } from './components/AppointmentDetail'
import { AppointmentDialog, type Draft } from './components/AppointmentDialog'
import { WeekGrid } from './components/WeekGrid'

export const AgendaClient = ({ initial }: { initial: AgendaInterface }) => {
  const t = useTranslations('appointments')
  const { hasPlan } = useSessionStore()
  const store = useAgendaStore(initial)
  const { agenda, isBusy, notify, startRespond } = store
  const { from, today, now, timezone, requests, athletes } = agenda
  const [selected, setSelected] = useState<AppointmentInterface | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const canAdd = hasPlan && athletes.length > 0
  const open = (day: string, minutes: number) => {
    if (!canAdd) return
    if (day < today) return notify(t('past'))
    setSelected(null)
    setDraft({ id: crypto.randomUUID(), day, minutes, appointment: null })
  }
  const when = (a: AppointmentInterface) => `${longDay(dayOf(a.startsAt, timezone))}, ${timeOf(a.startsAt, timezone)}`
  const link = 'inline-flex min-h-12 items-center rounded-full bg-surface px-5 font-bold'
  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="mr-auto">{t('week', { from: dayMonth(from), to: dayMonth(addDays(from, 6)) })}</h2>
        <Link href={`/citas?semana=${addDays(from, -7)}`} className={link}>{t('before')}</Link>
        <Link href={`/citas?semana=${addDays(from, 7)}`} className={link}>{t('after')}</Link>
        {canAdd && <Button icon="plus" onClick={() => open(today >= from && today <= addDays(from, 6) ? today : from < today ? today : from, 540)}>{t('new')}</Button>}
      </div>
      {!athletes.length && <p className="text-mute">{t('noAthletes')} <Link href="/atletas" className="font-semibold text-primary underline underline-offset-4">{t('invite')}</Link></p>}
      {requests.map((r) => (
        <section key={r.id} className="flex flex-wrap items-center gap-3 rounded-card bg-now px-6 py-4 text-night">
          <div className="min-w-0 flex-1 basis-60"><strong>{t('asks', { name: r.name || t('someone'), title: r.title })}</strong><p>{when(r)}, {r.place ?? t('kinds.video')}</p></div>
          {hasPlan && <><Button small tone="nightOutline" busy={isBusy(r.id)} onClick={() => startRespond(r.id, false)}>{t('decline')}</Button><Button small tone="night" busy={isBusy(r.id)} onClick={() => startRespond(r.id, true)}>{t('accept')}</Button></>}
        </section>
      ))}
      <WeekGrid agenda={agenda} onOpen={open} onSelect={setSelected} />
      {selected && !draft && <AppointmentDetail appointment={selected} when={when(selected)} isPast={selected.startsAt <= now} canEdit={hasPlan} store={store} onClose={() => setSelected(null)} onChange={() => setDraft({ id: selected.id, day: dayOf(selected.startsAt, timezone), minutes: 0, appointment: selected })} />}
      {draft && <AppointmentDialog draft={draft} store={store} onClose={() => { setDraft(null); setSelected(null) }} />}
    </>
  )
}
