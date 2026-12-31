'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { AthleteMonth } from '@/packages/components/calendar/AthleteMonth'
import { AssignProgram } from '@/packages/components/programs/AssignProgram'
import { CalendarTabs } from '@/packages/components/programs/CalendarTabs'
import { EnrollmentRow } from '@/packages/components/programs/EnrollmentRow'
import { UndoNote } from '@/packages/components/programs/UndoNote'
import { useEnrollmentsStore } from '@/packages/hooks/useStore/useEnrollmentsStore'
import type { EnrollmentsInterface } from '@/packages/store/slices/enrollments.slice'
import type { CalendarInterface } from '@/packages/types/CalendarInterface'
import { Button } from '@/packages/ui/Button'
import { SelectField } from '@/packages/ui/Field'
import { PageHeader } from '@/packages/ui/Layout'
import { SidePanel } from '@/packages/ui/SidePanel'
import { isOpenPause, pauseOf } from '@/packages/utils/enrollment'
import { firstName } from '@/packages/utils/text'
import { CopyPanel } from './components/CopyPanel'
import { GoalPanel } from './components/GoalPanel'
import { ShiftPanel, type ShiftKind } from './components/ShiftPanel'

type Panel = { kind: ShiftKind | 'goal'; id: string } | { kind: 'copy' | 'assign' }
type Props = { people: { id: string; name: string }[]; programs: EnrollmentsInterface; calendar: CalendarInterface }

// El calendario de una sola persona: aquí se copia, se recorre y se pausa (ADR-079).
export const AthleteCalendarClient = ({ people, programs, calendar }: Props) => {
  const t = useTranslations('enrollments')
  const c = useTranslations('calendar')
  const router = useRouter()
  const { data, isBusy, last, startAssign, startEnd, startMove, startPause, startResume, startGoal, startCopy, startUndo } = useEnrollmentsStore(programs)
  const [panel, setPanel] = useState<Panel | null>(null)
  const athlete = calendar.athletes[0]
  const name = firstName(athlete.name)
  const close = () => setPanel(null)
  const closeIf = (done: boolean) => { if (done) close(); return done }
  const picked = panel && 'id' in panel ? data.enrollments.find((e) => e.id === panel.id) : undefined
  const title = !panel ? '' : panel.kind === 'assign' ? t('formTitle') : t(`${panel.kind}.title`)

  const body = !panel ? null
    : panel.kind === 'copy' ? <CopyPanel calendar={calendar} people={people} programs={data.enrollments} isSaving={isBusy} onCopy={async (changes) => { closeIf(await startCopy(changes)) }} />
      : panel.kind === 'assign' ? <AssignProgram data={data} athleteId={athlete.id} isSaving={isBusy} onAssign={async (...args) => closeIf(await startAssign(...args))} />
        : !picked ? null
          : panel.kind === 'goal' ? <GoalPanel key={picked.id} enrollment={picked} suggested={data.programs.find((p) => p.id === picked.programId)?.goal ?? ''} today={data.today} isSaving={isBusy} onSave={async (goal) => { closeIf(await startGoal(picked, goal)) }} />
            : <ShiftPanel key={`${panel.kind}-${picked.id}`} kind={panel.kind} first={picked} enrollments={data.enrollments} calendar={calendar} name={name} isSaving={isBusy} onSave={async ({ picked: list, from, days, until, end, loose }) => {
              closeIf(await (panel.kind === 'move' ? startMove(list, from, days, end, loose) : panel.kind === 'pause' ? startPause(list, from, until, end, loose) : startResume(list, until!, end)))
            }} />

  return (
    <>
      <PageHeader title={c('title')} note={c('oneText')} actions={<Button tone="outline" icon="copy" onClick={() => setPanel({ kind: 'copy' })}>{t('copy.open')}</Button>} />
      <CalendarTabs />
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-72"><SelectField label={c('athlete')} value={athlete.id} onChange={(e) => router.push(`/calendario/atleta?atleta=${e.target.value}&desde=${calendar.from}`)}>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectField></div>
        <Button tone="outline" icon="plus" onClick={() => setPanel({ kind: 'assign' })}>{t('formTitle')}</Button>
      </div>
      {last && <div className="sticky top-4 z-20"><UndoNote last={last} isSaving={isBusy} onUndo={startUndo} /></div>}
      {data.enrollments.length ? (
        <ul aria-label={t('title')} className="overflow-hidden rounded-card border border-surface bg-bg">
          {data.enrollments.map((e) => {
            const pause = pauseOf(e, data.today)
            return (
              <EnrollmentRow key={e.id} enrollment={e} today={data.today} name={name} isSaving={isBusy} onEnd={() => startEnd(e, name)}>
                {pause
                  ? <Button small tone={isOpenPause(e) ? 'primary' : 'outline'} onClick={() => setPanel({ kind: 'resume', id: e.id })}>{t(isOpenPause(e) ? 'resume.open' : 'resume.change')}</Button>
                  : <><Button small tone="outline" onClick={() => setPanel({ kind: 'move', id: e.id })}>{t('move.open')}</Button><Button small tone="outline" onClick={() => setPanel({ kind: 'pause', id: e.id })}>{t('pause.open')}</Button></>}
                <Button small tone="text" onClick={() => setPanel({ kind: 'goal', id: e.id })}>{t(e.goal ? 'goal.edit' : 'goal.open')}</Button>
              </EnrollmentRow>
            )
          })}
        </ul>
      ) : <p className="text-mute">{t('none', { name })}</p>}
      <AthleteMonth initial={calendar} canEdit isAdding={false} base={`/calendario/atleta?atleta=${athlete.id}&`} programs={data.enrollments} onAdd={close} panel={panel && <SidePanel title={title} onClose={close}>{body}</SidePanel>} />
    </>
  )
}
