'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import type { useAgendaStore } from '@/packages/hooks/useStore/useAgendaStore'
import type { AppointmentInterface, Kind } from '@/packages/types/AppointmentInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Chips, SelectField, TextField } from '@/packages/ui/Field'
import { Stepper } from '@/packages/ui/Stepper'
import { dayOf, instantOf } from '@/packages/utils/dates'
import { clock, minutesOf, parseClock } from '@/packages/utils/hours'
import Link from 'next/link'

export type Draft = { id: string; day: string; minutes: number; appointment: AppointmentInterface | null }

export const AppointmentDialog = ({ draft, store, onClose }: { draft: Draft; store: ReturnType<typeof useAgendaStore>; onClose: () => void }) => {
  const t = useTranslations('appointments')
  const { agenda, isBusy, startCreate, startMove } = store
  const { athletes, locations, types, timezone, today, appointments, daysOff, hasVideoRoom } = agenda
  const old = draft.appointment
  const [form, setForm] = useState({
    athleteId: old?.athleteId ?? '', typeId: '', kind: old?.kind ?? ((locations.length ? 'in_person' : 'video') as Kind), locationId: old?.locationId ?? locations[0]?.id ?? '',
    day: draft.day, time: clock(old ? minutesOf(old.startsAt, timezone) : draft.minutes), length: old ? (Date.parse(old.endsAt) - Date.parse(old.startsAt)) / 60_000 : 60, weeks: 1,
  })
  const [error, setError] = useState('')
  const set = (part: Partial<typeof form>) => { setForm({ ...form, ...part }); setError('') }
  const start = form.day && form.time ? instantOf(form.day, parseClock(form.time), timezone) : null
  const clash = start && appointments.find((a) => a.id !== old?.id && Date.parse(a.startsAt) < start.getTime() + form.length * 60_000 && Date.parse(a.endsAt) > start.getTime())
  const needsPlace = form.kind === 'in_person' && !locations.length
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!start || start <= new Date()) return setError(t('past'))
    const data = { startsAt: start.toISOString(), minutes: form.length, kind: form.kind, locationId: form.kind === 'in_person' ? form.locationId : null }
    if (await (old ? startMove(old.id, data) : startCreate(draft.id, form.athleteId, data, form.typeId || null, form.weeks))) onClose()
  }
  return (
    <Dialog open side onClose={onClose} title={old ? t('changeTitle') : t('new')} note={old?.name}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {!old && (
          <><SelectField label={t('athlete')} required value={form.athleteId} onChange={(e) => set({ athleteId: e.target.value })}><option value="">{t('pick')}</option>{athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</SelectField>
            {types.length > 0 && <SelectField label={t('type')} value={form.typeId} onChange={(e) => { const type = types.find((x) => x.id === e.target.value); set({ typeId: e.target.value, ...(type ? { kind: type.kind, length: type.minutes } : {}) }) }}><option value="">{t('noType')}</option>{types.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</SelectField>}</>
        )}
        <div><p className="pb-1.5 text-[14px] leading-5 font-semibold">{t('where')}</p><Chips label={t('where')} value={form.kind} onPick={(kind) => set({ kind })} options={(['in_person', 'video'] as const).map((k) => ({ value: k, label: t(`kinds.${k}`) }))} /></div>
        {form.kind === 'in_person' ? needsPlace
          ? <p className="text-mute">{t('needPlace')} <Link href="/citas/ubicaciones" className="font-semibold text-primary underline underline-offset-4">{t('addPlace')}</Link></p>
          : <SelectField label={t('place')} value={form.locationId} onChange={(e) => set({ locationId: e.target.value })}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</SelectField>
          : !hasVideoRoom && <p className="text-mute">{t('needRoom')} <Link href="/configuracion?seccion=conexiones" className="font-semibold text-primary underline underline-offset-4">{t('addRoom')}</Link></p>}
        <div className="grid grid-cols-2 gap-3"><TextField label={t('day')} type="date" required min={today} value={form.day} onChange={(e) => set({ day: e.target.value })} /><TextField label={t('time')} type="time" required step={300} value={form.time} onChange={(e) => set({ time: e.target.value })} /></div>
        <Stepper label={t('length')} value={form.length} min={15} max={240} step={15} text={`${form.length} min`} onStep={(length) => set({ length })} />
        {!old && <Stepper label={t('repeat')} value={form.weeks} min={1} max={26} text={t('weeks', { count: form.weeks })} onStep={(weeks) => set({ weeks })} />}
        {clash && <p className="rounded-2xl bg-warn px-4 py-3 text-warn-ink">{t('clash', { name: clash.name || t('someone') })}</p>}
        {!clash && daysOff.includes(form.day) && <p className="rounded-2xl bg-warn px-4 py-3 text-warn-ink">{t('isDayOff')}</p>}
        {start && dayOf(start, timezone) !== form.day && <p className="text-mute">{t('odd')}</p>}
        {error && <p role="alert" className="text-err-ink"><strong>Error:</strong> {error}</p>}
        <Button type="submit" busy={isBusy('appointment')} disabled={needsPlace || Boolean(clash)}>{old ? t('saveChange') : t('book')}</Button>
      </form>
    </Dialog>
  )
}
