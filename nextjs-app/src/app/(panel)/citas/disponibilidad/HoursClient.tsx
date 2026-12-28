'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useBookingStore } from '@/packages/hooks/useStore/useBookingStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { BookingInterface, RuleInterface } from '@/packages/types/AppointmentInterface'
import { Button, IconButton } from '@/packages/ui/Button'
import { SelectField, TextField } from '@/packages/ui/Field'
import { Card } from '@/packages/ui/Layout'
import { longDay } from '@/packages/utils/dates'
import { clock, HALF_HOURS } from '@/packages/utils/hours'

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const
const CHOICES = { noticeHours: [0, 2, 12, 24, 48], bufferMin: [0, 5, 10, 15, 30], maxPerDay: [0, 1, 2, 3, 4, 5, 6, 8, 10, 12], windowWeeks: [2, 4, 8, 12] }
const box = 'h-12 rounded-field border border-edge bg-bg px-3 text-[16px]'

export const HoursClient = ({ initial }: { initial: BookingInterface }) => {
  const t = useTranslations('booking')
  const { hasPlan } = useSessionStore()
  const { booking, isBusy, startSaveRules, startSaveSettings, startDayOff } = useBookingStore(initial)
  const { settings, locations, daysOff, today } = booking
  const [draft, setDraft] = useState<RuleInterface[] | null>(null)
  const [day, setDay] = useState('')
  const rules = draft ?? booking.rules
  const clashes = (r: RuleInterface) => rules.some((x) => x !== r && x.weekday === r.weekday && x.start < r.end && r.start < x.end)
  const isWrong = rules.some((r) => r.end <= r.start || clashes(r))
  const change = (rule: RuleInterface, part: Partial<RuleInterface>) => setDraft(rules.map((r) => (r === rule ? { ...r, ...part } : r)))
  const addTo = (weekday: number) => {
    const last = Math.max(0, ...rules.filter((r) => r.weekday === weekday).map((r) => r.end))
    const start = last ? Math.min(last + 60, 1380) : 540
    setDraft([...rules, { weekday, start, end: Math.min(start + 120, 1440), locationId: locations[0]?.id ?? null }])
  }
  const copyToWeek = (weekday: number) => setDraft([...rules.filter((r) => r.weekday > 5 || r.weekday === weekday), ...DAYS.slice(0, 5).filter((d) => d !== weekday).flatMap((d) => rules.filter((r) => r.weekday === weekday).map((r) => ({ ...r, weekday: d })))])
  const options = (key: keyof typeof CHOICES, now: number) => [...new Set([...CHOICES[key], now])].sort((a, b) => a - b)
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <Card title={t('hours.title')} note={t('hours.text')} action={draft && <div className="flex gap-2"><Button small tone="quiet" onClick={() => setDraft(null)}>{t('discard')}</Button><Button small disabled={isWrong} busy={isBusy('rules')} onClick={async () => { if (await startSaveRules(rules)) setDraft(null) }}>{t('hours.save')}</Button></div>}>
        <ul>
          {DAYS.map((weekday) => {
            const mine = rules.filter((r) => r.weekday === weekday)
            return (
              <li key={weekday} className="flex flex-wrap gap-x-4 gap-y-2 border-t border-surface py-3">
                <strong className="w-24 pt-3">{t(`weekdays.${weekday}`)}</strong>
                <div className="flex min-w-0 flex-1 basis-72 flex-col gap-2">
                  {!mine.length && <span className="pt-3 text-mute">{t('hours.closed')}</span>}
                  {mine.map((r, i) => {
                    const wrong = r.end <= r.start ? t('hours.badOrder') : clashes(r) ? t('hours.clash') : ''
                    return (
                      <div key={i}>
                        <div className="flex flex-wrap items-center gap-2">
                          <select aria-label={t('hours.from')} disabled={!hasPlan} value={r.start} onChange={(e) => change(r, { start: Number(e.target.value) })} className={box}>{HALF_HOURS.slice(0, -1).map((m) => <option key={m} value={m}>{clock(m)}</option>)}</select>
                          <span>{t('hours.to')}</span>
                          <select aria-label={t('hours.until')} disabled={!hasPlan} value={r.end} onChange={(e) => change(r, { end: Number(e.target.value) })} className={box}>{HALF_HOURS.slice(1).map((m) => <option key={m} value={m}>{clock(m)}</option>)}</select>
                          <select aria-label={t('hours.where')} disabled={!hasPlan} value={r.locationId ?? ''} onChange={(e) => change(r, { locationId: e.target.value || null })} className={`${box} min-w-0 flex-1`}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}<option value="">{t('video')}</option></select>
                          {hasPlan && <IconButton icon="trash" label={t('hours.remove')} onClick={() => setDraft(rules.filter((x) => x !== r))} />}
                        </div>
                        {wrong && <p className="pt-1 text-[14px] text-err-ink"><strong>Error:</strong> {wrong}</p>}
                      </div>
                    )
                  })}
                </div>
                {hasPlan && <div className="flex items-start gap-1"><IconButton icon="plus" label={t('hours.add', { day: t(`weekdays.${weekday}`) })} disabled={rules.length >= 70 || mine.some((r) => r.end > 1380)} onClick={() => addTo(weekday)} />{weekday < 6 && mine.length > 0 && <IconButton icon="copy" label={t('hours.copy')} onClick={() => copyToWeek(weekday)} />}</div>}
              </li>
            )
          })}
        </ul>
        <p className="border-t border-surface pt-3 text-mute">{t('hours.placeHint')}</p>
      </Card>
      <div className="flex min-w-0 flex-col gap-6">
        <Card title={t('rules.title')}>
          <fieldset disabled={!hasPlan || isBusy('settings')} className="flex flex-col gap-4">
            <SelectField label={t('rules.notice')} value={settings.noticeHours} onChange={(e) => startSaveSettings({ ...settings, noticeHours: Number(e.target.value) })}>{options('noticeHours', settings.noticeHours).map((n) => <option key={n} value={n}>{n ? t('rules.hours', { n }) : t('rules.noNotice')}</option>)}</SelectField>
            <SelectField label={t('rules.buffer')} value={settings.bufferMin} onChange={(e) => startSaveSettings({ ...settings, bufferMin: Number(e.target.value) })}>{options('bufferMin', settings.bufferMin).map((n) => <option key={n} value={n}>{n ? `${n} min` : t('rules.noBuffer')}</option>)}</SelectField>
            <SelectField label={t('rules.max')} value={settings.maxPerDay ?? 0} onChange={(e) => startSaveSettings({ ...settings, maxPerDay: Number(e.target.value) || null })}>{options('maxPerDay', settings.maxPerDay ?? 0).map((n) => <option key={n} value={n}>{n || t('rules.noMax')}</option>)}</SelectField>
            <SelectField label={t('rules.window')} value={settings.windowWeeks} onChange={(e) => startSaveSettings({ ...settings, windowWeeks: Number(e.target.value) })}>{options('windowWeeks', settings.windowWeeks).map((n) => <option key={n} value={n}>{t('rules.weeks', { n })}</option>)}</SelectField>
          </fieldset>
        </Card>
        <Card title={t('daysOff.title')}>
          <ul>{daysOff.map((d) => <li key={d} className="flex min-h-12 items-center justify-between gap-2 border-t border-surface"><span>{longDay(d)}</span>{hasPlan && <IconButton icon="trash" label={t('daysOff.remove', { day: longDay(d) })} disabled={isBusy('dayOff')} onClick={() => startDayOff(d, false)} />}</li>)}</ul>
          {hasPlan && <form onSubmit={async (e) => { e.preventDefault(); if (await startDayOff(day, true)) setDay('') }} className="flex items-end gap-2 pt-2"><div className="flex-1"><TextField label={t('daysOff.day')} type="date" required min={today} value={day} onChange={(e) => setDay(e.target.value)} /></div><Button type="submit" tone="outline" busy={isBusy('dayOff')}>{t('daysOff.add')}</Button></form>}
        </Card>
      </div>
    </div>
  )
}
