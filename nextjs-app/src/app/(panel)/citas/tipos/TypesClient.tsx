'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useIsWide } from '@/packages/hooks/useIsWide'
import { useBookingStore } from '@/packages/hooks/useStore/useBookingStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { AppointmentTypeInterface, BookingInterface } from '@/packages/types/AppointmentInterface'
import { Button } from '@/packages/ui/Button'
import { IconTile } from '@/packages/ui/IconTile'
import { Badge, EmptyState, HeaderActions, HeaderNote } from '@/packages/ui/Layout'
import { PickRow } from '@/packages/ui/PickRow'
import { SidePanel } from '@/packages/ui/SidePanel'
import { TypeEditor } from '../components/TypeEditor'

export const TypesClient = ({ initial }: { initial: BookingInterface }) => {
  const t = useTranslations('booking')
  const { hasPlan } = useSessionStore()
  const isWide = useIsWide()
  const store = useBookingStore(initial)
  const { types, athletes } = store.booking
  // Sin nadie que reserve, un tipo solo sirve para agendar más rápido.
  const isOpen = athletes.some((a) => a.access !== 'none')
  const [draft, setDraft] = useState<AppointmentTypeInterface | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const saved = types.find((x) => x.id === picked) ?? (isWide && !draft ? types[0] : undefined)
  const current = hasPlan ? saved ?? draft : null
  const close = () => { setDraft(null); setPicked(null) }
  const create = () => { setPicked(null); setDraft({ id: crypto.randomUUID(), name: '', minutes: 60, kind: 'in_person', autoConfirm: false, changeLimitHours: 12, max: 1, period: 'week' }) }
  const add = hasPlan && types.length < 20 && <Button icon="plus" onClick={create}>{t('types.new')}</Button>
  return (
    <>
      <HeaderNote>{t('types.text')}</HeaderNote>
      {types.length > 0 && <HeaderActions>{add}</HeaderActions>}
      <div className={`grid items-start gap-6 ${current ? 'xl:grid-cols-[minmax(0,1fr)_400px]' : ''}`}>
        {!types.length ? <EmptyState title={t('types.empty')} text={t('types.emptyText')} action={add} /> : (
          <ul className="flex min-w-0 flex-col gap-3">
            {types.map((x) => (
              <li key={x.id}><PickRow isPicked={x.id === current?.id} onPick={hasPlan ? () => { setDraft(null); setPicked(x.id) } : undefined}>
                <IconTile name="appointments" tone={x.kind === 'video' ? 'video' : 'inPerson'} size={52} />
                <span className="min-w-0 flex-1 basis-44"><strong className="block break-words">{x.name}</strong><span className="block text-mute">{x.minutes} min, {t(x.kind === 'video' ? 'video' : 'inPerson').toLowerCase()}{isOpen && `, ${(x.max === null ? t('types.noLimit') : t(`types.per.${x.period}`, { count: x.max })).toLowerCase()}`}</span></span>
                {isOpen && <Badge>{t(x.autoConfirm ? 'types.auto' : 'types.manual')}</Badge>}
              </PickRow></li>
            ))}
          </ul>
        )}
        {current && <SidePanel title={t(saved ? 'types.editTitle' : 'types.new')} onClose={close}><TypeEditor key={current.id} type={current} isNew={!saved} isOpen={isOpen} store={store} onDeleted={close} onSaved={() => { setDraft(null); setPicked(isWide ? current.id : null) }} /></SidePanel>}
      </div>
    </>
  )
}
