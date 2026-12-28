import { texts } from '@/packages/i18n/server'
import { ButtonLink } from '@/packages/ui/Button'
import { EmptyState } from '@/packages/ui/Layout'

export const AthleteMissing = () => {
  const t = texts('athlete')
  return <EmptyState title={t('missing.title')} text={t('missing.text')} action={<ButtonLink href="/atletas">{t('missing.back')}</ButtonLink>} />
}
