'use client'

import { useTranslations } from 'next-intl'
import { DISCIPLINES } from '@/packages/constants/disciplines'
import type { DraftInterface } from '@/packages/types/WorkoutInterface'
import { SelectField, TextArea, TextField } from '@/packages/ui/Field'
import { Card } from '@/packages/ui/Layout'
import { Stepper } from '@/packages/ui/Stepper'

export const DetailsCard = ({ draft, isAssigned, onChange }: { draft: DraftInterface; isAssigned: boolean; onChange: (part: Partial<DraftInterface>) => void }) => {
  const t = useTranslations('builder.details')
  const common = useTranslations('common.disciplines')
  const blur = (key: 'title' | 'objective' | 'notes') => (value: string) => { if (value !== draft[key]) onChange({ [key]: value }) }
  return (
    <Card title={t('title')}>
      <div className="flex flex-col gap-4" key={`${draft.title}|${draft.objective}|${draft.notes}`}>
        <TextField label={t('name')} required maxLength={120} defaultValue={draft.title} onBlur={(e) => blur('title')(e.target.value)} />
        {!isAssigned && (
          <div className="grid grid-cols-2 gap-3">
            <SelectField label={t('type')} value={draft.discipline} onChange={(e) => onChange({ discipline: e.target.value })}>{DISCIPLINES.map((d) => <option key={d} value={d}>{common(d)}</option>)}</SelectField>
            <SelectField label={t('difficulty')} value={draft.difficulty} onChange={(e) => onChange({ difficulty: e.target.value as DraftInterface['difficulty'] })}>{(['easy', 'medium', 'hard'] as const).map((d) => <option key={d} value={d}>{t(d)}</option>)}</SelectField>
          </div>
        )}
        <Stepper label={t('minutes')} value={draft.minutes ?? 0} min={5} max={600} step={5} text={draft.minutes ? `${draft.minutes} min` : t('noMinutes')} onStep={(minutes) => onChange({ minutes: draft.minutes ? minutes : 60 })} />
        <TextField label={t('objective')} maxLength={500} defaultValue={draft.objective} onBlur={(e) => blur('objective')(e.target.value)} />
        <TextArea label={t('notes')} hint={t('notesHint')} maxLength={2000} defaultValue={draft.notes} onBlur={(e) => blur('notes')(e.target.value)} />
      </div>
    </Card>
  )
}
