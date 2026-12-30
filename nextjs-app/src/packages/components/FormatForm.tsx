'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import type { BaseType, FormatParameters } from '@/packages/types/WorkoutInterface'
import { Button } from '@/packages/ui/Button'
import { SelectField, TextField } from '@/packages/ui/Field'
import { FormatFields } from './FormatFields'

const TYPES: BaseType[] = ['sets', 'amrap', 'emom', 'for_time', 'intervals', 'free']

// El mismo formulario en Ejercicios y al agregar un bloque (ADR-075).
export const FormatForm = ({ isSaving, onSave }: { isSaving: boolean; onSave: (name: string, type: BaseType, parameters: FormatParameters) => void }) => {
  const t = useTranslations('exercises.formats')
  const [name, setName] = useState('')
  const [type, setType] = useState<BaseType>('amrap')
  const [parameters, setParameters] = useState<FormatParameters>({ time_cap_ms: 720_000 })
  const submit = (e: FormEvent) => { e.preventDefault(); onSave(name.trim(), type, parameters) }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <TextField label={t('name')} required maxLength={60} pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} />
      <SelectField label={t('type')} value={type} onChange={(e) => { setType(e.target.value as BaseType); setParameters({}) }}>{TYPES.map((x) => <option key={x} value={x}>{t(`types.${x}`)}</option>)}</SelectField>
      <FormatFields type={type} value={parameters} onFields={setParameters} />
      <Button type="submit" busy={isSaving}>{t('save')}</Button>
    </form>
  )
}
