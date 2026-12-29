'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import type { useBookingStore } from '@/packages/hooks/useStore/useBookingStore'
import type { LocationInterface } from '@/packages/types/AppointmentInterface'
import { Button } from '@/packages/ui/Button'
import { ConfirmButton } from '@/packages/ui/ConfirmButton'
import { TextArea, TextField } from '@/packages/ui/Field'

type Props = { place: LocationInterface; isNew: boolean; store: ReturnType<typeof useBookingStore>; onSaved: () => void; onDeleted: () => void }
export const PlaceEditor = ({ place, isNew, store, onSaved, onDeleted }: Props) => {
  const t = useTranslations('booking')
  const { isBusy, startSaveLocation, startDeleteLocation } = store
  const [form, setForm] = useState(place)
  const submit = async (e: FormEvent) => { e.preventDefault(); if (await startSaveLocation({ ...form, name: form.name.trim() })) onSaved() }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <TextField label={t('name')} required pattern=".*\S.*" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <TextField label={t('places.address')} maxLength={300} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
      <TextArea label={t('places.directions')} placeholder={t('places.directionsHint')} maxLength={500} value={form.directions} onChange={(e) => setForm({ ...form, directions: e.target.value })} />
      <p className="rounded-[18px] bg-soft px-4 py-3">{t('places.privacy')}</p>
      {form.address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(form.address)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center self-start font-bold text-link underline underline-offset-4">{t('places.map')}</a>}
      <div className="flex flex-wrap gap-2.5">{!isNew && <ConfirmButton label={t('delete')} title={t('places.deleteTitle')} text={t('places.deleteText', { name: place.name })} busy={isBusy('location')} onConfirm={async () => { if (await startDeleteLocation(place)) onDeleted() }} />}<Button type="submit" className="flex-1" busy={isBusy('location')}>{t('save')}</Button></div>
    </form>
  )
}
