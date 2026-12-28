import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { AnalysisData } from './AnalysisData'

export const metadata: Metadata = { title: texts('analysis')('title') }
const Page = ({ searchParams }: PageProps<'/analisis'>) => <Suspense fallback={<PageSkeleton />}><AnalysisData range={searchParams.then((p) => p.semanas)} /></Suspense>
export default Page
