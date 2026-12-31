import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { FeesData } from './FeesData'

export const metadata: Metadata = { title: texts('fees')('title') }
const Page = () => <Suspense fallback={<PageSkeleton />}><FeesData /></Suspense>
export default Page
