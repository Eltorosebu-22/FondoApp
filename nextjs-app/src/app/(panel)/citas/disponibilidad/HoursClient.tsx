'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useBookingStore } from '@/packages/hooks/useStore/useBookingStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { BookingInterface, BookingRulesInterface, RuleInterface } from '@/packages/types/AppointmentInterface'
import { Button } from '@/packages/ui/Button'
import { Card, HeaderActions, HeaderNote } from '@/packages/ui/Layout'
import { clashes, wrongRule } from '@/packages/utils/hours'
import { BookingAccess } from './components/BookingAccess'
import { DaysOff } from './components/DaysOff'
import { HoursGrid } from './components/HoursGrid'
import { HoursList } from './components/HoursList'
import { RuleEditor } from './components/RuleEditor'
import { RuleSteppers } from './components/RuleSteppers'

export const HoursClient = ({ initial }: { initial: BookingInterface }) => {
  const t = useTranslations('booking')
  const { hasPlan } = useSessionStore()
  const store = useBookingStore(initial)
  const { booking, isBusy, notify, startSaveRules, startSaveSettings } = store
  const { locations } = booking
  const [draftRules, setDraftRules] = useState<RuleInterface[] | null>(null)
  const [draftSettings, setDraftSettings] = useState<BookingRulesInterface | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const rules = draftRules ?? booking.rules
  const settings = draftSettings ?? booking.settings
  const current = picked === null ? undefined : rules[picked]
  const isWrong = rules.some((r) => wrongRule(rules, r))

  const change = (index: number, part: Partial<RuleInterface>) => setDraftRules(rules.map((r, i) => (i === index ? { ...r, ...part } : r)))
  const removeAt = (index: number) => { setDraftRules(rules.filter((_, i) => i !== index)); setPicked(null) }
  const addAt = (weekday: number, start: number) => {
    if (rules.length >= 70) return notify(t('hours.tooMany'))
    const next = [120, 60, 30].map((length) => ({ weekday, start, end: Math.min(start + length, 1440), locationId: locations[0]?.id ?? null })).find((r) => !clashes(rules, r))
    if (!next) return notify(t('hours.clash'))
    setDraftRules([...rules, next])
    setPicked(rules.length)
  }
  // Pasa los horarios de un día a los demás de lunes a viernes, sin tocar lo que ya tengan a esa hora.
  const copyToWeek = (list: RuleInterface[]) => {
    const added = [1, 2, 3, 4, 5].flatMap((weekday) => list.map((r) => ({ ...r, weekday }))).filter((r) => !clashes(rules, r))
    if (!added.length || rules.length + added.length > 70) return notify(t(added.length ? 'hours.tooMany' : 'hours.nothingToCopy'))
    setDraftRules([...rules, ...added])
  }
  const discard = () => { setDraftRules(null); setDraftSettings(null); setPicked(null) }
  const save = async () => {
    if (draftRules) { if (!await startSaveRules(draftRules)) return; setDraftRules(null); setPicked(null) }
    if (draftSettings && await startSaveSettings(draftSettings)) setDraftSettings(null)
  }
  // Los horarios y las reglas solo sirven si alguien puede reservar.
  const isOpen = booking.athletes.some((a) => a.access !== 'none')
  const isDirty = Boolean(draftRules || draftSettings)
  return (
    <>
      <HeaderNote>{t('hours.text')}</HeaderNote>
      {hasPlan && isOpen && <HeaderActions><Button tone="quiet" disabled={!isDirty} onClick={discard}>{t('discard')}</Button><Button disabled={!isDirty || isWrong} busy={isBusy('rules') || isBusy('settings')} onClick={save}>{t('hours.save')}</Button></HeaderActions>}
      {!isOpen && <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]"><BookingAccess store={store} canEdit={hasPlan} /><DaysOff store={store} canEdit={hasPlan} /></div>}
      {isOpen && <><BookingAccess store={store} canEdit={hasPlan} />
      <ul className="flex gap-4 text-[14px] max-lg:hidden">
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3.5 rounded bg-free" />{t('inPerson')}</li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3.5 rounded bg-video" />{t('video')}</li>
      </ul>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <HoursGrid rules={rules} locations={locations} picked={picked} canEdit={hasPlan} onPick={setPicked} onAdd={addAt} />
          <HoursList rules={rules} locations={locations} canEdit={hasPlan} onChange={change} onRemove={removeAt} onAdd={addAt} onCopy={copyToWeek} />
          <p className="pt-3 text-mute">{t('hours.placeHint')}</p>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          {current && picked !== null && <div className="max-lg:hidden"><RuleEditor rule={current} error={wrongRule(rules, current)} locations={locations} settings={settings} onChange={(part) => change(picked, part)} onCopy={() => copyToWeek([current])} onRemove={() => removeAt(picked)} onDone={() => setPicked(null)} /></div>}
          <Card title={t('rules.title')}><RuleSteppers settings={settings} disabled={!hasPlan} onChange={(part) => setDraftSettings({ ...settings, ...part })} /></Card>
          <DaysOff store={store} canEdit={hasPlan} />
        </div>
      </div></>}
    </>
  )
}
