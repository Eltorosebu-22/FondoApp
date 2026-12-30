'use client'

import { useTranslations } from 'next-intl'
import { useRenewStore } from '@/packages/hooks/useStore/useRenewStore'
import { Button } from '@/packages/ui/Button'
import { EmptyState, PageSkeleton } from '@/packages/ui/Layout'

export const Renew = () => {
  const { hasFailed, startRenew } = useRenewStore()
  const t = useTranslations('common.error')
  return hasFailed ? <EmptyState title={t('network')} action={<Button onClick={startRenew}>{t('retry')}</Button>} /> : <PageSkeleton />
}
