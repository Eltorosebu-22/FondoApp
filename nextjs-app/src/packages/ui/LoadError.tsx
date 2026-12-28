'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Button } from './Button'
import { EmptyState } from './Layout'

export const LoadError = () => {
  const router = useRouter()
  const t = useTranslations('common.error')
  return <EmptyState title={t('section')} action={<Button onClick={() => router.refresh()}>{t('retry')}</Button>} />
}
