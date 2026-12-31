'use client'

import { useTranslations } from 'next-intl'
import type { useBookingStore } from '@/packages/hooks/useStore/useBookingStore'
import type { BookingAccess as Access } from '@/packages/types/AppointmentInterface'
import { Avatar, Card } from '@/packages/ui/Layout'

const OPTIONS: Access[] = ['none', 'book', 'move']

// A quién deja reservar el coach. Por defecto a nadie: él pone las citas.
export const BookingAccess = ({ store, canEdit }: { store: ReturnType<typeof useBookingStore>; canEdit: boolean }) => {
  const t = useTranslations('booking.access')
  const { booking: { athletes }, isBusy, startAccess } = store
  const pick = (label: string, value: Access | '', onPick: (access: Access) => void) => (
    <select aria-label={label} value={value} disabled={!canEdit || isBusy('access')} onChange={(e) => onPick(e.target.value as Access)} className="min-h-12 w-full rounded-2xl border-2 border-surface bg-bg px-3 font-semibold disabled:text-off-ink sm:w-64">
      {value === '' && <option value="">{t('choose')}</option>}
      {OPTIONS.map((o) => <option key={o} value={o}>{t(`options.${o}`)}</option>)}
    </select>
  )
  return (
    <Card title={t('title')} note={t('text')}>
      {!athletes.length ? <p className="text-mute">{t('empty')}</p> : (
        <ul className="sm:max-h-[420px] sm:overflow-y-auto">
          {athletes.length > 1 && <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-surface py-2.5"><strong className="min-w-0 flex-1 basis-40">{t('all')}</strong>{pick(t('all'), athletes.every((a) => a.access === athletes[0].access) ? athletes[0].access : '', (access) => startAccess(athletes.map((a) => a.id), access, t('everyone')))}</li>}
          {athletes.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-surface py-2.5">
              <span className="flex min-w-0 flex-1 basis-40 items-center gap-3"><Avatar name={a.name} /><span className="min-w-0 break-words">{a.name}</span></span>
              {pick(t('of', { name: a.name }), a.access, (access) => startAccess([a.id], access, a.name))}
            </li>
          ))}
        </ul>
      )}
      <p className="pt-3 text-[14px] leading-5 text-mute">{t('moveText')}</p>
    </Card>
  )
}
