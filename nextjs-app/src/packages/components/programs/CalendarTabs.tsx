import { useTranslations } from 'next-intl'
import { Tabs } from '@/packages/ui/Tabs'

export const CalendarTabs = () => {
  const t = useTranslations('enrollments.tabs')
  return <Tabs pills label={t('label')} tabs={[{ href: '/calendario', label: t('week') }, { href: '/calendario/atleta', label: t('one') }, { href: '/calendario/programas', label: t('programs') }]} />
}
