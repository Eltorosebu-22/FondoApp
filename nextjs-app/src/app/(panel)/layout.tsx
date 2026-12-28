import { Suspense } from 'react'
import { StoreProvider } from '@/packages/store/StoreProvider'
import { ToastHost } from '@/packages/ui/ToastHost'
import { AppShell } from './components/AppShell'
import { SessionData } from './components/SessionData'

// No es async ni lee cookies: el mismo HTML para cualquier coach.
const PanelLayout = ({ children }: LayoutProps<'/'>) => (
  <StoreProvider>
    <Suspense fallback={null}><SessionData /></Suspense>
    <AppShell>{children}</AppShell>
    <ToastHost />
  </StoreProvider>
)

export default PanelLayout
