import { texts } from '@/packages/i18n/server'
import { PageHeader } from '@/packages/ui/Layout'
import { Tabs } from '@/packages/ui/Tabs'

const TABS = ['agenda', 'hours', 'types', 'places', 'reminders'] as const
const HREFS = { agenda: '/citas', hours: '/citas/disponibilidad', types: '/citas/tipos', places: '/citas/ubicaciones', reminders: '/citas/recordatorios' }

const Layout = ({ children }: LayoutProps<'/citas'>) => {
  const t = texts('appointments')
  return <><PageHeader title={t('title')} /><Tabs label={t('title')} tabs={TABS.map((key) => ({ href: HREFS[key], label: t(`tabs.${key}`) }))} />{children}</>
}
export default Layout
