'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

export const FormError = ({ children }: { children: ReactNode }) => {
  const t = useTranslations('common')
  return <p role="alert" className="rounded-field bg-err px-4 py-3 text-err-ink"><strong>{t('errorLabel')}:</strong> {children}</p>
}
export const Notice = ({ children }: { children: ReactNode }) => <p role="status" className="rounded-field bg-ok px-4 py-3 text-ok-ink">{children}</p>
