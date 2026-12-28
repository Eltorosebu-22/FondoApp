import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { SettingsData } from './SettingsData'

export const metadata: Metadata = { title: texts('settings')('title') }
const Page = ({ searchParams }: PageProps<'/configuracion'>) => <Suspense fallback={<PageSkeleton />}><SettingsData section={searchParams.then((p) => p.seccion)} /></Suspense>
export default Page
