import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { SharedHeader } from '@/packages/ui/Layout'
import { AdminLink } from './components/AdminLink'
import { SettingsNav } from './components/SettingsNav'

// Configuración y Suscripción comparten este marco: al pasar de una a otra solo cambia el contenido.
const Layout = ({ children }: LayoutProps<'/'>) => (
  <div className="relative flex flex-col gap-[22px]">
    <SharedHeader title={texts('settings')('title')} />
    <div className="grid items-start gap-6 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-12">
      <SettingsNav><Suspense fallback={null}><AdminLink /></Suspense></SettingsNav>
      <div className="flex min-w-0 flex-col gap-[22px]">{children}</div>
    </div>
  </div>
)
export default Layout
