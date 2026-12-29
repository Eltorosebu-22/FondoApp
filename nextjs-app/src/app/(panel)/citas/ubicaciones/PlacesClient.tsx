'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { useBookingStore } from '@/packages/hooks/useStore/useBookingStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { BookingInterface, LocationInterface } from '@/packages/types/AppointmentInterface'
import { Button } from '@/packages/ui/Button'
import { ConfirmButton } from '@/packages/ui/ConfirmButton'
import { Dialog } from '@/packages/ui/Dialog'
import { TextArea, TextField } from '@/packages/ui/Field'
import { EmptyState } from '@/packages/ui/Layout'

export const PlacesClient = ({ initial }: { initial: BookingInterface }) => {
  const t = useTranslations('booking')
  const { hasPlan } = useSessionStore()
  const { booking, isBusy, startSaveLocation, startDeleteLocation } = useBookingStore(initial)
  const { locations, rules } = booking
  const [form, setForm] = useState<LocationInterface | null>(null)
  const isNew = !locations.some((l) => l.id === form?.id)
  const add = hasPlan && locations.length < 20 && <Button icon="plus" onClick={() => setForm({ id: crypto.randomUUID(), name: '', address: '', directions: '' })}>{t('places.new')}</Button>
  const daysAt = (id: string) => [...new Set(rules.filter((r) => r.locationId === id).map((r) => t(`weekdays.${r.weekday as 1}`)))].join(', ')
  const submit = async (e: FormEvent) => { e.preventDefault(); if (form && await startSaveLocation({ ...form, name: form.name.trim() })) setForm(null) }
  return (
    <>
      {!locations.length ? <EmptyState title={t('places.empty')} text={t('places.emptyText')} action={add} /> : (
        <><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-mute">{t('places.text')}</p>{add}</div>
          <ul className="grid gap-3 lg:grid-cols-2">{locations.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-3 rounded-card border border-surface p-5">
              <div className="min-w-0 flex-1 basis-52"><strong className="block break-words">{l.name}</strong><span className="block break-words text-mute">{l.address || t('places.noAddress')}</span><span className="text-[14px] text-mute">{daysAt(l.id) || t('places.noHours')}</span></div>
              {l.address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.address)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t('places.map')}</a>}
              {hasPlan && <Button small tone="quiet" onClick={() => setForm(l)}>{t('edit')}</Button>}
            </li>
          ))}</ul></>
      )}
      <Dialog open={form !== null} onClose={() => setForm(null)} title={isNew ? t('places.new') : t('places.editTitle')} note={t('places.privacy')}>
        {form && (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <TextField label={t('name')} required pattern=".*\S.*" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <TextField label={t('places.address')} maxLength={300} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <TextArea label={t('places.directions')} maxLength={500} value={form.directions} onChange={(e) => setForm({ ...form, directions: e.target.value })} />
            <div className="flex flex-wrap gap-2.5"><Button type="submit" className="flex-1" busy={isBusy('location')}>{t('save')}</Button>{!isNew && <ConfirmButton label={t('delete')} title={t('places.deleteTitle')} text={t('places.deleteText', { name: form.name })} busy={isBusy('location')} onConfirm={async () => { if (await startDeleteLocation(form)) setForm(null) }} />}</div>
          </form>
        )}
      </Dialog>
    </>
  )
}
