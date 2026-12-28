import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { NoticesData } from './NoticesData'

export const metadata: Metadata = { title: texts('notices')('title') }
const Page = () => <Suspense fallback={<PageSkeleton />}><NoticesData /></Suspense>
export default Page
