import type { Metadata } from 'next'
import { AppShell } from '@/app/(panel)/components/AppShell'
import { StoreProvider } from '@/packages/store/StoreProvider'
import { Renew } from './Renew'

export const metadata: Metadata = { robots: { index: false } }
// Se ve igual que el panel mientras carga. El proxy manda aquí cuando la sesión venció.
const Page = () => <StoreProvider><AppShell><Renew /></AppShell></StoreProvider>
export default Page
