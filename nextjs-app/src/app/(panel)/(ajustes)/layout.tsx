import { Suspense } from 'react'
import { LogoutButton } from '@/packages/components/LogoutButton'
import { texts } from '@/packages/i18n/server'
import { PageHeader } from '@/packages/ui/Layout'
import { AdminLink } from './components/AdminLink'
import { SettingsNav } from './components/SettingsNav'

// Configuración y Suscripción comparten este marco: al pasar de una a otra solo cambia el contenido.
const Layout = ({ children }: LayoutProps<'/'>) => (
  <>
    <PageHeader title={texts('settings')('title')} actions={<LogoutButton small />} />
    <div className="grid items-start gap-6 lg:grid-cols-[210px_minmax(0,1fr)]">
      <SettingsNav><Suspense fallback={null}><AdminLink /></Suspense></SettingsNav>
      <div className="flex min-w-0 flex-col gap-[22px]">{children}</div>
    </div>
  </>
)
export default Layout
