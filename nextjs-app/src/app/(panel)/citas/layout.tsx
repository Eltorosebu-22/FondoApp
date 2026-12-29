import { texts } from '@/packages/i18n/server'
import { SharedHeader } from '@/packages/ui/Layout'
import { Tabs } from '@/packages/ui/Tabs'

const TABS = ['agenda', 'hours', 'types', 'places', 'reminders'] as const
const HREFS = { agenda: '/citas', hours: '/citas/disponibilidad', types: '/citas/tipos', places: '/citas/ubicaciones', reminders: '/citas/recordatorios' }

// La nota y los botones del encabezado los pone cada pestaña con HeaderNote y HeaderActions.
const Layout = ({ children }: LayoutProps<'/citas'>) => {
  const t = texts('appointments')
  return <div className="relative flex min-w-0 flex-col gap-[22px]"><SharedHeader title={t('title')} /><Tabs pills label={t('title')} tabs={TABS.map((key) => ({ href: HREFS[key], label: t(`tabs.${key}`) }))} />{children}</div>
}
export default Layout
