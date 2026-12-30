import { useTranslations } from 'next-intl'
import { Tabs } from '@/packages/ui/Tabs'

export const RoutineTabs = () => {
  const t = useTranslations('programs.tabs')
  return <Tabs pills label={t('label')} tabs={[{ href: '/rutinas', label: t('workouts') }, { href: '/rutinas/programas', label: t('programs') }]} />
}
