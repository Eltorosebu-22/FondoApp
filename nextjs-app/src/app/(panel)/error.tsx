'use client'

import { useTranslations } from 'next-intl'
import { Button } from '@/packages/ui/Button'
import { EmptyState } from '@/packages/ui/Layout'

const PanelError = ({ reset }: { error: Error; reset: () => void }) => {
  const t = useTranslations('common.error')
  return <EmptyState title={t('section')} text={t('network')} action={<Button onClick={reset}>{t('retry')}</Button>} />
}
export default PanelError
