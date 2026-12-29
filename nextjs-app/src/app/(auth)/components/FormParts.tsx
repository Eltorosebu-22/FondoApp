'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Note } from '@/packages/ui/Note'

export const FormError = ({ children }: { children: ReactNode }) => {
  const t = useTranslations('common')
  return <Note tone="err"><strong>{t('errorLabel')}:</strong> {children}</Note>
}
export const Notice = ({ children }: { children: ReactNode }) => <Note tone="ok" live>{children}</Note>
