import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { PlanData } from './PlanData'

export const metadata: Metadata = { title: texts('plan')('title') }
const Page = () => <Suspense fallback={<PageSkeleton />}><PlanData /></Suspense>
export default Page
