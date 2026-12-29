'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import type { useBookingStore } from '@/packages/hooks/useStore/useBookingStore'
import type { AppointmentTypeInterface } from '@/packages/types/AppointmentInterface'
import { Button, IconButton } from '@/packages/ui/Button'
import { ConfirmButton } from '@/packages/ui/ConfirmButton'
import { Dialog } from '@/packages/ui/Dialog'
import { Chips, SelectField, Switch, TextField } from '@/packages/ui/Field'
import { Stepper } from '@/packages/ui/Stepper'

type Props = { type: AppointmentTypeInterface; isNew: boolean; store: ReturnType<typeof useBookingStore>; onClose: () => void }
const HOURS = [0, 2, 12, 24, 48]

export const TypeDialog = ({ type, isNew, store, onClose }: Props) => {
  const t = useTranslations('booking')
  const { booking, isBusy, startSaveType, startDeleteType, startLimit } = store
  const [form, setForm] = useState(type)
  const [athlete, setAthlete] = useState('')
  const set = (part: Partial<AppointmentTypeInterface>) => setForm({ ...form, ...part })
  const limits = booking.limits.filter((l) => l.typeId === type.id)
  const nameOf = (id: string) => booking.athletes.find((a) => a.id === id)?.name
  const submit = async (e: FormEvent) => { e.preventDefault(); if (await startSaveType({ ...form, name: form.name.trim() })) onClose() }
  const title = (text: string) => <p className="pb-1.5 text-[14px] leading-5 font-semibold">{text}</p>
  return (
    <Dialog open side onClose={onClose} title={isNew ? t('types.new') : t('types.editTitle')}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextField label={t('name')} required pattern=".*\S.*" maxLength={80} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        <Stepper label={t('types.length')} value={form.minutes} min={15} max={240} step={15} text={`${form.minutes} min`} onStep={(minutes) => set({ minutes })} />
        <div>{title(t('types.where'))}<Chips label={t('types.where')} value={form.kind} onPick={(kind) => set({ kind })} options={[{ value: 'in_person', label: t('inPerson') }, { value: 'video', label: t('video') }]} /></div>
        <div>{title(t('types.who'))}<Chips label={t('types.who')} value={form.audience} onPick={(audience) => set({ audience })} options={(['athletes', 'anyone'] as const).map((a) => ({ value: a, label: t(`types.audience.${a}`) }))} />{form.audience === 'anyone' && <p className="pt-1.5 text-[14px] leading-5 text-mute">{t('types.anyoneText')}</p>}</div>
        <div className="grid grid-cols-2 gap-3">
          <SelectField label={t('types.limit')} value={form.max ?? 0} onChange={(e) => set({ max: Number(e.target.value) || null })}><option value={0}>{t('types.noLimit')}</option>{Array.from({ length: Math.max(10, form.max ?? 0) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</SelectField>
          {form.max !== null && <SelectField label={t('types.each')} value={form.period} onChange={(e) => set({ period: e.target.value as AppointmentTypeInterface['period'] })}>{(['day', 'week', 'month', 'once'] as const).map((p) => <option key={p} value={p}>{t(`types.periods.${p}`)}</option>)}</SelectField>}
        </div>
        <Switch label={t('types.auto')} hint={t(form.autoConfirm ? 'types.autoOn' : 'types.autoOff')} checked={form.autoConfirm} onToggle={(autoConfirm) => set({ autoConfirm })} />
        <SelectField label={t('types.change')} hint={t('types.changeHint')} value={form.changeLimitHours} onChange={(e) => set({ changeLimitHours: Number(e.target.value) })}>{[...new Set([...HOURS, form.changeLimitHours])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n ? t('types.hoursBefore', { n }) : t('types.always')}</option>)}</SelectField>
        <div className="flex flex-wrap gap-2.5"><Button type="submit" className="flex-1" busy={isBusy('type')}>{t('save')}</Button>{!isNew && <ConfirmButton label={t('delete')} title={t('types.deleteTitle')} text={t('types.deleteText', { name: type.name })} busy={isBusy('type')} onConfirm={async () => { if (await startDeleteType(type)) onClose() }} />}</div>
      </form>
      {!isNew && type.max !== null && (
        <section className="border-t border-surface pt-4">
          <h3 className="font-bold">{t('types.exceptions')}</h3><p className="text-mute">{t('types.exceptionsText')}</p>
          <ul>{limits.filter((l) => nameOf(l.athleteId)).map((l) => <li key={l.athleteId} className="flex min-h-12 items-center justify-between gap-2 border-t border-surface"><span>{nameOf(l.athleteId)}: {t(`types.per.${type.period}`, { count: l.max })}</span><IconButton icon="trash" label={t('types.removeException', { name: nameOf(l.athleteId)! })} disabled={isBusy('limit')} onClick={() => startLimit(type.id, l.athleteId, null)} /></li>)}</ul>
          <div className="flex items-end gap-2 pt-2"><div className="min-w-0 flex-1"><SelectField label={t('types.exceptionFor')} value={athlete} onChange={(e) => setAthlete(e.target.value)}><option value="">{t('types.pick')}</option>{booking.athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</SelectField></div>
            <Button tone="outline" disabled={!athlete || (limits.find((l) => l.athleteId === athlete)?.max ?? type.max) >= 30} busy={isBusy('limit')} onClick={() => startLimit(type.id, athlete, (limits.find((l) => l.athleteId === athlete)?.max ?? type.max!) + 1)}>{t('types.oneMore')}</Button></div>
        </section>
      )}
    </Dialog>
  )
}
