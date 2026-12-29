import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Icon } from '@/packages/ui/Icon'

export const BackLink = () => {
  const t = useTranslations('plan')
  return <Link href="/plan" className="-mb-3 flex min-h-11 items-center gap-2 self-start font-bold text-link"><Icon name="left" size={16} />{t('back')}</Link>
}
