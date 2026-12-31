'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { CalendarChange } from '@/packages/supabase/services/apiDelivery'
import type { CalendarInterface } from '@/packages/types/CalendarInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Switch } from '@/packages/ui/Field'
import { Stepper } from '@/packages/ui/Stepper'
import { MAX_CHANGES } from '@/packages/utils/calendar'
import { addDays } from '@/packages/utils/dates'

type Props = { open: boolean; onClose: () => void; calendar: CalendarInterface; isSaving: boolean; onApply: (changes: CalendarChange[]) => Promise<boolean> }
export const RepeatWeek = ({ open, onClose, calendar, isSaving, onApply }: Props) => {
  const t = useTranslations('calendar')
  const [weeks, setWeeks] = useState(1)
  const [withProgram, setWithProgram] = useState(false)
  const all = calendar.assignments.filter((a) => calendar.athletes.some((x) => x.id === a.athleteId))
  const ofProgram = all.filter((a) => a.enrollmentId).length
  // Un programa ya trae sus semanas: repetirlo las duplicaría. El coach decide (ADR-079).
  const source = all.filter((a) => withProgram || !a.enrollmentId)
  const most = Math.max(1, Math.min(12, Math.floor(MAX_CHANGES / Math.max(1, source.length))))
  const list = Array.from({ length: weeks }, (_, w) => source.map((a): CalendarChange => ({ op: 'copy', id: crypto.randomUUID(), athlete_user_id: a.athleteId, from_assignment_id: a.id, date: addDays(a.date, 7 * (w + 1)) }))).flat()
    .filter((c) => c.op === 'copy' && c.date >= calendar.today)
  return (
    <Dialog open={open} onClose={onClose} title={t('repeatTitle')} note={t('repeatText')} footer={<Button busy={isSaving} disabled={!list.length} onClick={async () => { if (await onApply(list)) onClose() }}>{t('repeatCount', { count: list.length })}</Button>}>
      <Stepper label={t('during')} value={Math.min(weeks, most)} min={1} max={most} text={t('weeks', { count: weeks })} onStep={setWeeks} />
      {ofProgram > 0 && <Switch label={t('repeatProgram', { count: ofProgram })} hint={t(withProgram ? 'repeatProgramOn' : 'repeatProgramOff')} checked={withProgram} onToggle={setWithProgram} />}
    </Dialog>
  )
}
