import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { AthletesData } from './AthletesData'

export const metadata: Metadata = { title: texts('roster')('title') }
const Page = () => <Suspense fallback={<PageSkeleton />}><AthletesData /></Suspense>
export default Page
