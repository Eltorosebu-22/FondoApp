import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { HoursData } from './HoursData'

export const metadata: Metadata = { title: texts('appointments')('tabs.hours') }
const Page = () => <Suspense fallback={<PageSkeleton />}><HoursData /></Suspense>
export default Page
