'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Button } from '@/packages/ui/Button'
import { HeaderActions, HeaderNote } from '@/packages/ui/Layout'

type Props = { title: string; note: string; isDirty?: boolean; isWrong?: boolean; isSaving?: boolean; onSave?: () => void; onDiscard?: () => void; aside?: ReactNode; children: ReactNode }
// Una sección de Configuración: va directo sobre el fondo y se guarda desde el encabezado.
export const SectionForm = ({ title, note, isDirty = false, isWrong, isSaving, onSave, onDiscard, aside, children }: Props) => {
  const t = useTranslations('settings')
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!isWrong) onSave?.() }} className={`grid items-start gap-x-8 gap-y-6 ${aside ? 'xl:grid-cols-[minmax(0,1fr)_270px]' : ''}`}>
      <div className="flex max-w-[640px] min-w-0 flex-col gap-5">
        <div><h2>{title}</h2><p className="text-mute">{note}</p></div>
        {children}
      </div>
      {aside && <aside className="min-w-0 max-w-[340px]">{aside}</aside>}
      <div className="flex flex-wrap items-center gap-3">
        <HeaderNote live>{t(isSaving ? 'saving' : isDirty ? 'unsaved' : 'allSaved')}</HeaderNote>
        <HeaderActions><Button tone="quiet" disabled={!isDirty || isSaving} onClick={onDiscard}>{t('discard')}</Button><Button type="submit" busy={isSaving} disabled={!isDirty || isWrong}>{t('save')}</Button></HeaderActions>
      </div>
    </form>
  )
}
