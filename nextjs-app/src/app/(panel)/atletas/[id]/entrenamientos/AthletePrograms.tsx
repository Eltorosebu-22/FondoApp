'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { AssignProgram } from '@/packages/components/programs/AssignProgram'
import { EnrollmentRow } from '@/packages/components/programs/EnrollmentRow'
import { UndoNote } from '@/packages/components/programs/UndoNote'
import { useEnrollmentsStore } from '@/packages/hooks/useStore/useEnrollmentsStore'
import type { EnrollmentsInterface } from '@/packages/store/slices/enrollments.slice'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { firstName } from '@/packages/utils/text'

// Los programas de un atleta, arriba de su calendario. Usa el mismo cuadro que Calendario.
export const AthletePrograms = ({ initial, canEdit }: { initial: EnrollmentsInterface; canEdit: boolean }) => {
  const t = useTranslations('enrollments')
  const { data, isBusy, last, startAssign, startEnd, startUndo } = useEnrollmentsStore(initial)
  const [isOpen, setIsOpen] = useState(false)
  const athlete = data.athletes[0]
  if (!canEdit && !data.enrollments.length) return null
  return (
    <section aria-label={t('title')} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2>{t('title')}</h2>{canEdit && <div className="flex flex-wrap gap-2.5"><ButtonLink small tone="text" href={`/calendario/atleta?atleta=${athlete.id}`}>{t('goCalendar')}</ButtonLink><Button small tone="outline" icon="plus" onClick={() => setIsOpen(true)}>{t('formTitle')}</Button></div>}</div>
      <UndoNote last={last} isSaving={isBusy} onUndo={startUndo} />
      {data.enrollments.length
        ? <ul className="overflow-hidden rounded-card border border-surface bg-bg">{data.enrollments.map((e) => <EnrollmentRow key={e.id} enrollment={e} today={data.today} name={firstName(athlete.name)} isSaving={isBusy} onEnd={() => startEnd(e, firstName(athlete.name))} />)}</ul>
        : <p className="text-mute">{t('none', { name: firstName(athlete.name) })}</p>}
      <Dialog side open={isOpen} onClose={() => setIsOpen(false)} title={t('formTitle')} note={t('for', { name: athlete.name })}>
        <AssignProgram data={data} athleteId={athlete.id} isSaving={isBusy} onAssign={async (...args) => { const done = await startAssign(...args); if (done) setIsOpen(false); return done }} />
      </Dialog>
    </section>
  )
}
