'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { EnrollmentInterface } from '@/packages/types/EnrollmentInterface'
import { Button } from '@/packages/ui/Button'
import { TextField } from '@/packages/ui/Field'
import { Note } from '@/packages/ui/Note'
import { addDays, shortDay } from '@/packages/utils/dates'

type Props = { enrollment: EnrollmentInterface; suggested: string; today: string; isSaving: boolean; onSave: (goal: EnrollmentInterface['goal']) => void }
export const GoalPanel = ({ enrollment: { goal, end }, suggested, today, isSaving, onSave }: Props) => {
  const t = useTranslations('enrollments')
  const [name, setName] = useState(goal?.name ?? (suggested.slice(0, 60) || t('goal.example')))
  const [date, setDate] = useState(goal?.date ?? '')
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); onSave({ name: name.trim(), date }) }}>
      <h2 className="hidden xl:block">{t('goal.title')}</h2>
      <p className="text-mute">{t('goal.text')}</p>
      <TextField label={t('goal.name')} required maxLength={60} pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} />
      <TextField label={t('goal.date')} type="date" required min={today} max={addDays(today, 720)} value={date} onChange={(e) => setDate(e.target.value)} />
      {date && end > date && <Note tone="warn" live>{t('late', { goal: name, date: shortDay(date).toLowerCase() })}</Note>}
      <Button type="submit" busy={isSaving}>{t('goal.save')}</Button>
      {goal && <Button tone="quiet" busy={isSaving} onClick={() => onSave(null)}>{t('goal.remove')}</Button>}
    </form>
  )
}
