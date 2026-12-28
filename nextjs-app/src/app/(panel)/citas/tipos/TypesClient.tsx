'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useBookingStore } from '@/packages/hooks/useStore/useBookingStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { AppointmentTypeInterface, BookingInterface } from '@/packages/types/AppointmentInterface'
import { Button } from '@/packages/ui/Button'
import { Badge, EmptyState } from '@/packages/ui/Layout'
import { TypeDialog } from '../components/TypeDialog'

export const TypesClient = ({ initial }: { initial: BookingInterface }) => {
  const t = useTranslations('booking')
  const { hasPlan } = useSessionStore()
  const store = useBookingStore(initial)
  const { types } = store.booking
  const [editing, setEditing] = useState<AppointmentTypeInterface | null>(null)
  const create = () => setEditing({ id: crypto.randomUUID(), name: '', minutes: 60, kind: 'in_person', audience: 'athletes', autoConfirm: true, changeLimitHours: 12, max: 1, period: 'week' })
  const add = hasPlan && <Button icon="plus" onClick={create}>{t('types.new')}</Button>
  if (!types.length) return <>{<EmptyState title={t('types.empty')} text={t('types.emptyText')} action={add} />}{editing && <TypeDialog type={editing} isNew store={store} onClose={() => setEditing(null)} />}</>
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-mute">{t('types.text')}</p>{types.length < 20 && add}</div>
      <ul className="grid gap-3 lg:grid-cols-2">
        {types.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-3 rounded-card border border-surface p-5">
            <div className="min-w-0 flex-1 basis-52"><strong className="block break-words">{x.name}</strong><span className="text-mute">{x.minutes} min, {t(x.kind === 'video' ? 'video' : 'inPerson')}, {x.max === null ? t('types.noLimit') : t(`types.per.${x.period}`, { count: x.max })}</span></div>
            <Badge tone={x.audience === 'anyone' ? 'now' : 'plain'}>{t(`types.audience.${x.audience}`)}</Badge>
            {hasPlan && <Button small tone="quiet" onClick={() => setEditing(x)}>{t('edit')}</Button>}
          </li>
        ))}
      </ul>
      {editing && <TypeDialog key={editing.id} type={types.find((x) => x.id === editing.id) ?? editing} isNew={!types.some((x) => x.id === editing.id)} store={store} onClose={() => setEditing(null)} />}
    </>
  )
}
