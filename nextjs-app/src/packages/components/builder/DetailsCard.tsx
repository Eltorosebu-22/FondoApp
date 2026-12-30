'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { DisciplinesDialog } from '@/packages/components/DisciplinesDialog'
import type { DisciplineInterface, DraftInterface } from '@/packages/types/WorkoutInterface'
import { Button } from '@/packages/ui/Button'
import { SelectField, TextArea, TextField } from '@/packages/ui/Field'
import { Card } from '@/packages/ui/Layout'
import { Stepper } from '@/packages/ui/Stepper'

export const DetailsCard = ({ draft, disciplines, isAssigned, onChange }: { draft: DraftInterface; disciplines: DisciplineInterface[]; isAssigned: boolean; onChange: (part: Partial<DraftInterface>) => void }) => {
  const t = useTranslations('builder.details')
  const types = useTranslations('workouts.types')
  const [choosing, setChoosing] = useState(false)
  const blur = (key: 'title' | 'objective' | 'notes') => (value: string) => { if (value !== draft[key]) onChange({ [key]: value }) }
  return (
    <Card title={t('title')}>
      <div className="flex flex-col gap-4" key={`${draft.title}|${draft.objective}|${draft.notes}`}>
        <TextField label={t('name')} required maxLength={120} defaultValue={draft.title} onBlur={(e) => blur('title')(e.target.value)} />
        {!isAssigned && (
          <div className="grid grid-cols-2 gap-x-3">
            <SelectField label={t('type')} value={draft.discipline} onChange={(e) => onChange({ discipline: e.target.value })}>{disciplines.filter((d) => d.inUse || d.code === draft.discipline).map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}</SelectField>
            <SelectField label={t('difficulty')} value={draft.difficulty} onChange={(e) => onChange({ difficulty: e.target.value as DraftInterface['difficulty'] })}>{(['easy', 'medium', 'hard'] as const).map((d) => <option key={d} value={d}>{t(d)}</option>)}</SelectField>
            <div className="col-span-2 pt-1"><Button small tone="text" onClick={() => setChoosing(true)}>{types('open')}</Button></div>
          </div>
        )}
        <Stepper label={t('minutes')} value={draft.minutes ?? 0} min={5} max={600} step={5} text={draft.minutes ? `${draft.minutes} min` : t('noMinutes')} onStep={(minutes) => onChange({ minutes: draft.minutes ? minutes : 60 })} />
        <TextField label={t('objective')} maxLength={500} defaultValue={draft.objective} onBlur={(e) => blur('objective')(e.target.value)} />
        <TextArea label={t('notes')} hint={t('notesHint')} maxLength={2000} defaultValue={draft.notes} onBlur={(e) => blur('notes')(e.target.value)} />
      </div>
      <DisciplinesDialog open={choosing} types={disciplines} onClose={() => setChoosing(false)} onCreated={(discipline) => { onChange({ discipline }); setChoosing(false) }} />
    </Card>
  )
}
