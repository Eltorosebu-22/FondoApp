'use client'

import { useTranslations } from 'next-intl'
import type { AgendaInterface, AppointmentInterface } from '@/packages/types/AppointmentInterface'
import { Badge } from '@/packages/ui/Layout'
import { dayOf, daysFrom, inDay, longDay, timeOf, weekdayName } from '@/packages/utils/dates'
import { clock, minutesOf } from '@/packages/utils/hours'

const HOUR = 52
type Props = { agenda: AgendaInterface; onOpen: (day: string, minutes: number) => void; onSelect: (a: AppointmentInterface) => void }

export const WeekGrid = ({ agenda, onOpen, onSelect }: Props) => {
  const t = useTranslations('appointments')
  const { from, today, timezone, appointments, daysOff } = agenda
  const days = daysFrom(from, 7)
  const spots = appointments.map((a) => {
    const start = minutesOf(a.startsAt, timezone)
    return { a, day: dayOf(a.startsAt, timezone), start, length: (Date.parse(a.endsAt) - Date.parse(a.startsAt)) / 60_000 }
  })
  const first = Math.min(7, ...spots.map((s) => Math.floor(s.start / 60)))
  const last = Math.max(20, ...spots.map((s) => Math.ceil((s.start + s.length) / 60)))
  const hours = Array.from({ length: Math.min(last, 24) - first }, (_, i) => first + i)
  const look = (a: AppointmentInterface) => (a.status === 'requested' ? 'border-2 border-now bg-note text-ink' : a.kind === 'video' ? 'bg-now text-night' : 'bg-primary text-on-primary')
  return (
    <>
      <ul className="flex flex-wrap gap-4 text-[14px] max-lg:hidden xl:absolute xl:top-[102px] xl:right-0">
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3.5 rounded bg-primary" />{t('kinds.in_person')}</li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3.5 rounded bg-now" />{t('kinds.video')}</li>
      </ul>
      <div className="overflow-x-auto rounded-card border border-surface bg-bg max-lg:hidden">
        <div className="grid min-w-[820px] grid-cols-[60px_repeat(7,minmax(0,1fr))]">
          <span className="bg-soft" />
          {days.map((d) => <span key={d} className="bg-soft py-3 text-center font-semibold"><span className={`rounded-full px-2.5 py-1 ${d === today ? 'bg-now text-night' : 'text-mute'}`}>{weekdayName(d)} {Number(d.slice(8))}</span>{daysOff.includes(d) && <span className="block pt-1 text-[14px] leading-5 text-mute">{t('dayOff')}</span>}</span>)}
          <div aria-hidden="true">{hours.map((h) => <span key={h} style={{ height: HOUR }} className="block border-t border-surface pt-0.5 pr-2 text-right text-[14px] leading-5 text-mute">{h}:00</span>)}</div>
          {days.map((d) => (
            <div key={d} className={`relative border-l border-surface ${d === today ? 'bg-today' : d < today || daysOff.includes(d) ? 'bg-soft' : ''}`}>
              {hours.map((h) => <button key={h} type="button" tabIndex={-1} aria-label={t('addAt', { day: inDay(d), time: clock(h * 60) })} onClick={() => onOpen(d, h * 60)} style={{ height: HOUR }} className="block w-full border-t border-surface hover:bg-surface/60" />)}
              {spots.filter((s) => s.day === d).map(({ a, start, length }) => (
                <button key={a.id} type="button" onClick={() => onSelect(a)} style={{ top: ((start - first * 60) / 60) * HOUR + 2, height: Math.max(24, (length / 60) * HOUR - 4) }} className={`absolute inset-x-1 overflow-hidden rounded-xl px-1.5 text-left text-[14px] leading-5 ${look(a)}`}>
                  <strong className="block truncate">{a.name || t('someone')}</strong>
                  {length >= 45 && <span className="block truncate tracking-tight">{timeOf(a.startsAt, timezone).replace(/^0/, '')}{a.status === 'scheduled' && d >= today ? `, ${t('unconfirmed')}` : ''}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-4 lg:hidden">
        {!spots.length && <p className="rounded-card border border-surface bg-bg p-8 text-center text-mute">{t('empty')}</p>}
        {days.filter((d) => spots.some((s) => s.day === d)).map((d) => (
          <section key={d}><h3 className="pb-2 font-bold">{longDay(d)}</h3>
            <ul className="flex flex-col gap-2">{spots.filter((s) => s.day === d).map(({ a }) => (
              <li key={a.id}><button type="button" onClick={() => onSelect(a)} className="flex min-h-16 w-full items-center gap-3 rounded-[20px] border border-surface bg-bg px-4 py-2.5 text-left"><strong className="tabular-nums">{timeOf(a.startsAt, timezone)}</strong><span className="min-w-0 flex-1"><strong className="block truncate">{a.name || t('someone')}</strong><span className="block truncate text-mute">{a.place ?? t('kinds.video')}</span></span><Badge tone={a.status === 'confirmed' ? 'ok' : a.status === 'requested' ? 'now' : 'plain'}>{t(`status.${a.status}`)}</Badge></button></li>
            ))}</ul></section>
        ))}
      </div>
    </>
  )
}
