import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { SummaryData } from './SummaryData'

export const metadata: Metadata = { title: texts('athlete')('tabs.summary') }
const Page = ({ params }: PageProps<'/atletas/[id]'>) => <Suspense fallback={<PageSkeleton />}><SummaryData params={params} /></Suspense>
export default Page
