'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { useBookingStore } from '@/packages/hooks/useStore/useBookingStore'
import { Button } from '@/packages/ui/Button'
import { TextField } from '@/packages/ui/Field'
import { Card } from '@/packages/ui/Layout'
import { longDay } from '@/packages/utils/dates'

export const DaysOff = ({ store, canEdit }: { store: ReturnType<typeof useBookingStore>; canEdit: boolean }) => {
  const t = useTranslations('booking.daysOff')
  const { booking, isBusy, startDayOff } = store
  const [day, setDay] = useState('')
  return (
    <Card title={t('title')}>
      <ul>{booking.daysOff.map((d) => <li key={d} className="flex min-h-12 items-center justify-between gap-2 border-t border-surface"><span>{longDay(d)}</span>{canEdit && <Button small tone="text" aria-label={t('remove', { day: longDay(d) })} disabled={isBusy('dayOff')} onClick={() => startDayOff(d, false)}>{t('quit')}</Button>}</li>)}</ul>
      {canEdit && <form onSubmit={async (e) => { e.preventDefault(); if (await startDayOff(day, true)) setDay('') }} className="flex items-end gap-2 pt-2"><div className="min-w-0 flex-1"><TextField label={t('day')} type="date" required min={booking.today} value={day} onChange={(e) => setDay(e.target.value)} /></div><Button type="submit" disabled={!day} busy={isBusy('dayOff')}>{t('add')}</Button></form>}
    </Card>
  )
}
