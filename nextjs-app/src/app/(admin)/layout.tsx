import { Suspense } from 'react'
import { StoreProvider } from '@/packages/store/StoreProvider'
import { ToastHost } from '@/packages/ui/ToastHost'
import { AdminBar } from './AdminBar'
import { PanelLink } from './PanelLink'

const AdminLayout = ({ children }: LayoutProps<'/'>) => (
  <StoreProvider><AdminBar><Suspense fallback={null}><PanelLink /></Suspense></AdminBar><main className="panel mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-6 sm:px-8">{children}</main><ToastHost /></StoreProvider>
)
export default AdminLayout
