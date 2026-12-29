'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Button } from '@/packages/ui/Button'
import { Card } from '@/packages/ui/Layout'

type Props = { title: string; note: string; isDirty: boolean; isWrong?: boolean; isSaving: boolean; onSave: () => void; onDiscard: () => void; children: ReactNode }
export const SectionForm = ({ title, note, isDirty, isWrong, isSaving, onSave, onDiscard, children }: Props) => {
  const t = useTranslations('settings')
  return (
    <Card title={title} note={note}>
      <form onSubmit={(e) => { e.preventDefault(); if (!isWrong) onSave() }} className="flex flex-col gap-4">
        {children}
        <div className="flex flex-wrap gap-2.5 pt-1"><Button type="submit" busy={isSaving} disabled={!isDirty || isWrong}>{t(isDirty ? 'save' : 'allSaved')}</Button>{isDirty && <Button tone="quiet" onClick={onDiscard}>{t('discard')}</Button>}</div>
      </form>
    </Card>
  )
}
