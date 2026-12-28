import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { CalendarData } from './CalendarData'

export const metadata: Metadata = { title: texts('calendar')('title') }
const Page = ({ searchParams }: PageProps<'/calendario'>) => <Suspense fallback={<PageSkeleton />}><CalendarData searchParams={searchParams} /></Suspense>
export default Page
