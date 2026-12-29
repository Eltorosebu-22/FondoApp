'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useIsWide } from '@/packages/hooks/useIsWide'
import { useBookingStore } from '@/packages/hooks/useStore/useBookingStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { BookingInterface, LocationInterface } from '@/packages/types/AppointmentInterface'
import { Button } from '@/packages/ui/Button'
import { IconTile } from '@/packages/ui/IconTile'
import { Badge, EmptyState, HeaderActions, HeaderNote } from '@/packages/ui/Layout'
import { PickRow } from '@/packages/ui/PickRow'
import { SidePanel } from '@/packages/ui/SidePanel'
import { PlaceEditor } from '../components/PlaceEditor'

export const PlacesClient = ({ initial }: { initial: BookingInterface }) => {
  const t = useTranslations('booking')
  const { hasPlan } = useSessionStore()
  const isWide = useIsWide()
  const store = useBookingStore(initial)
  const { locations, rules } = store.booking
  const [draft, setDraft] = useState<LocationInterface | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const saved = locations.find((l) => l.id === picked) ?? (isWide && !draft ? locations[0] : undefined)
  const current = hasPlan ? saved ?? draft : null
  const close = () => { setDraft(null); setPicked(null) }
  const add = hasPlan && locations.length < 20 && <Button icon="plus" onClick={() => { setPicked(null); setDraft({ id: crypto.randomUUID(), name: '', address: '', directions: '' }) }}>{t('places.new')}</Button>
  const daysAt = (id: string) => [...new Set(rules.filter((r) => r.locationId === id).map((r) => r.weekday))].sort((a, b) => a - b).map((d) => t(`weekdays.${d as 1}`).slice(0, 3)).join(', ')
  return (
    <>
      <HeaderNote>{t('places.text')}</HeaderNote>
      {locations.length > 0 && <HeaderActions>{add}</HeaderActions>}
      <div className={`grid items-start gap-6 ${current ? 'xl:grid-cols-[minmax(0,1fr)_400px]' : ''}`}>
        {!locations.length ? <EmptyState title={t('places.empty')} text={t('places.emptyText')} action={add} /> : (
          <ul className="flex min-w-0 flex-col gap-3">
            {locations.map((l) => (
              <li key={l.id}><PickRow isPicked={l.id === current?.id} onPick={hasPlan ? () => { setDraft(null); setPicked(l.id) } : undefined}>
                <IconTile name="place" tone="inPerson" size={52} />
                <span className="min-w-0 flex-1 basis-44"><strong className="block break-words">{l.name}</strong><span className="block break-words text-mute">{l.address || t('places.noAddress')}</span></span>
                <Badge>{daysAt(l.id) || t('places.noHours')}</Badge>
              </PickRow></li>
            ))}
          </ul>
        )}
        {current && <SidePanel title={t(saved ? 'places.editTitle' : 'places.new')} onClose={close}><PlaceEditor key={current.id} place={current} isNew={!saved} store={store} onDeleted={close} onSaved={() => { setDraft(null); setPicked(isWide ? current.id : null) }} /></SidePanel>}
      </div>
    </>
  )
}
