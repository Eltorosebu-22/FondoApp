import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { EnrollmentsData } from './EnrollmentsData'

export const metadata: Metadata = { title: texts('enrollments')('title') }
const Page = ({ searchParams }: PageProps<'/calendario/programas'>) => <Suspense fallback={<PageSkeleton />}><EnrollmentsData searchParams={searchParams} /></Suspense>
export default Page
