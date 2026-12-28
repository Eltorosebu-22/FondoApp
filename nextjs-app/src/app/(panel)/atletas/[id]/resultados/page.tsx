import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { ResultsData } from './ResultsData'

export const metadata: Metadata = { title: texts('athlete')('tabs.results') }
const Page = ({ params }: PageProps<'/atletas/[id]/resultados'>) => <Suspense fallback={<PageSkeleton />}><ResultsData params={params} /></Suspense>
export default Page
