'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { useAgendaStore } from '@/packages/hooks/useStore/useAgendaStore'
import type { AppointmentInterface } from '@/packages/types/AppointmentInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Badge } from '@/packages/ui/Layout'

type Props = { appointment: AppointmentInterface; when: string; isPast: boolean; canEdit: boolean; store: ReturnType<typeof useAgendaStore>; onClose: () => void; onChange: () => void }
export const AppointmentDetail = ({ appointment: a, when, isPast, canEdit, store, onClose, onChange }: Props) => {
  const t = useTranslations('appointments')
  const [cancelling, setCancelling] = useState(false)
  const { isBusy, startCancel, startRespond } = store
  const cancel = async (following: boolean) => { if (await startCancel(a.id, following)) onClose() }
  const respond = async (accept: boolean) => { if (await startRespond(a.id, accept)) onClose() }
  return (
    <Dialog open onClose={onClose} title={cancelling ? t('cancelTitle') : a.name || t('someone')} note={when}>
      {cancelling ? (
        <><p>{t('cancelText')}</p>
          <div className="flex flex-col gap-2.5"><Button tone="danger" busy={isBusy('cancel')} onClick={() => cancel(false)}>{t(a.seriesId ? 'cancelOne' : 'cancel')}</Button>{a.seriesId && <Button tone="danger" busy={isBusy('cancel')} onClick={() => cancel(true)}>{t('cancelSeries')}</Button>}<Button tone="quiet" onClick={() => setCancelling(false)}>{t('keep')}</Button></div></>
      ) : (
        <><p className="flex flex-wrap items-center gap-2"><strong>{a.title}</strong><Badge tone={a.status === 'confirmed' ? 'ok' : 'plain'}>{t(`status.${a.status}`)}</Badge>{a.move && <Badge tone="now">{t('moving')}</Badge>}{a.isGuest && <Badge>{t('guest')}</Badge>}</p>
          <p className="text-mute">{a.place ?? t('kinds.video')}</p>
          <div className="flex flex-wrap gap-2.5">
            {!isPast && canEdit && a.status === 'requested' && <><Button tone="outline" busy={isBusy(a.id)} onClick={() => respond(false)}>{t('decline')}</Button><Button busy={isBusy(a.id)} onClick={() => respond(true)}>{t('accept')}</Button></>}
            {!isPast && canEdit && a.status !== 'requested' && <Button onClick={onChange}>{t('change')}</Button>}
            {a.whatsapp && <a href={`https://wa.me/${a.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full bg-surface px-5 font-bold">WhatsApp</a>}
            {!a.isGuest && <Link href={`/atletas/${a.athleteId}`} className="inline-flex min-h-12 items-center rounded-full bg-surface px-5 font-bold">{t('seeAthlete')}</Link>}
            {!isPast && a.status !== 'requested' && <Button tone="danger" onClick={() => setCancelling(true)}>{t('cancel')}</Button>}
          </div></>
      )}
    </Dialog>
  )
}
