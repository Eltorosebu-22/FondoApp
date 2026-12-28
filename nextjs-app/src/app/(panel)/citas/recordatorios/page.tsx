import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { RemindersData } from './RemindersData'

export const metadata: Metadata = { title: texts('appointments')('tabs.reminders') }
const Page = () => <Suspense fallback={<PageSkeleton />}><RemindersData /></Suspense>
export default Page
