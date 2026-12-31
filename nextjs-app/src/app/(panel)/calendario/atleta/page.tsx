import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { AthleteCalendarData } from './AthleteCalendarData'

export const metadata: Metadata = { title: texts('calendar')('title') }
const Page = ({ searchParams }: PageProps<'/calendario/atleta'>) => <Suspense fallback={<PageSkeleton />}><AthleteCalendarData searchParams={searchParams} /></Suspense>
export default Page
