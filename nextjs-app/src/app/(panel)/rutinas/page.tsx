import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { WorkoutsData } from './WorkoutsData'

export const metadata: Metadata = { title: texts('workouts')('title') }
const Page = () => <Suspense fallback={<PageSkeleton />}><WorkoutsData /></Suspense>
export default Page
