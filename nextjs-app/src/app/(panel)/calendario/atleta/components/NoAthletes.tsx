'use client'

import { useTranslations } from 'next-intl'
import { ButtonLink } from '@/packages/ui/Button'
import { EmptyState, PageHeader } from '@/packages/ui/Layout'

export const NoAthletes = () => {
  const t = useTranslations('calendar')
  return <><PageHeader title={t('title')} /><EmptyState title={t('noAthletes')} text={t('noAthletesText')} action={<ButtonLink href="/atletas">{t('goAthletes')}</ButtonLink>} /></>
}
