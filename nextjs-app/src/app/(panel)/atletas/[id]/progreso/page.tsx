import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { ProgressData } from './ProgressData'

export const metadata: Metadata = { title: texts('athlete')('tabs.progress') }
const Page = ({ params }: PageProps<'/atletas/[id]/progreso'>) => <Suspense fallback={<PageSkeleton />}><ProgressData params={params} /></Suspense>
export default Page
