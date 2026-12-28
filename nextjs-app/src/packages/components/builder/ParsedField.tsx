'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { TextField } from '@/packages/ui/Field'

type Props<T> = { label: string; hint?: string; value: string; parse: (text: string) => T | null; onValue: (value: T | undefined) => void }

// Texto libre que se convierte en valor. Si no se entiende, avisa y no cambia la rutina.
export const ParsedField = <T,>({ label, hint, value, parse, onValue }: Props<T>) => {
  const t = useTranslations('builder')
  const [text, setText] = useState(value)
  const isWrong = text.trim() !== '' && parse(text) === null
  return <TextField label={label} hint={hint} value={text} error={isWrong ? t('notUnderstood') : ''} onChange={(e) => {
    setText(e.target.value)
    const parsed = e.target.value.trim() ? parse(e.target.value) : undefined
    if (parsed !== null) onValue(parsed)
  }} />
}
