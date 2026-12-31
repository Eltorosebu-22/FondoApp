'use client'

import { useTranslations } from 'next-intl'
import { AssignProgram } from '@/packages/components/programs/AssignProgram'
import { CalendarTabs } from '@/packages/components/programs/CalendarTabs'
import { EnrollmentRow } from '@/packages/components/programs/EnrollmentRow'
import { UndoNote } from '@/packages/components/programs/UndoNote'
import { useEnrollmentsStore } from '@/packages/hooks/useStore/useEnrollmentsStore'
import type { EnrollmentsInterface } from '@/packages/store/slices/enrollments.slice'
import { ButtonLink } from '@/packages/ui/Button'
import { Card, EmptyState, PageHeader } from '@/packages/ui/Layout'
import { firstName } from '@/packages/utils/text'

export const EnrollmentsClient = ({ initial, picked }: { initial: EnrollmentsInterface; picked: string | null }) => {
  const t = useTranslations('enrollments')
  const calendar = useTranslations('calendar')
  const { data, isBusy, last, startAssign, startEnd, startUndo } = useEnrollmentsStore(initial)
  const people = new Map(data.athletes.map((a) => [a.id, a.name]))
  // Juntos los de cada atleta: primero el principal.
  const following = data.athletes.flatMap((a) => data.enrollments.filter((e) => e.athleteId === a.id))
  return (
    <>
      <PageHeader title={calendar('title')} note={t('note')} />
      <CalendarTabs />
      {!data.athletes.length ? <EmptyState title={calendar('noAthletes')} text={calendar('noAthletesText')} action={<ButtonLink href="/atletas">{calendar('goAthletes')}</ButtonLink>} /> : (
        <>
          {last && <div className="sticky top-4 z-20"><UndoNote last={last} isSaving={isBusy} onUndo={startUndo} /></div>}
          <div className="grid items-start gap-[18px] xl:grid-cols-[minmax(0,1fr)_420px]">
            <Card title={t('formTitle')} className="xl:order-2"><AssignProgram data={data} picked={picked} isSaving={isBusy} onAssign={startAssign} /></Card>
            {following.length ? (
              <section aria-label={t('following')} className="overflow-hidden rounded-card border border-surface bg-bg">
                <h2 className="bg-soft px-5 py-3">{t('following')}</h2>
                <ul>{following.map((e) => <EnrollmentRow key={e.id} enrollment={e} today={data.today} name={people.get(e.athleteId)!} isSaving={isBusy} onEnd={() => startEnd(e, firstName(people.get(e.athleteId)!))} href={`/calendario/atleta?atleta=${e.athleteId}`} />)}</ul>
              </section>
            ) : <EmptyState title={t('empty')} text={t('emptyText')} />}
          </div>
        </>
      )}
    </>
  )
}
