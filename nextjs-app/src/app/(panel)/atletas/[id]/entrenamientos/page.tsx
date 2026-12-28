import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { AthletePlanData } from './AthletePlanData'

export const metadata: Metadata = { title: texts('athlete')('tabs.workouts') }
const Page = ({ params, searchParams }: PageProps<'/atletas/[id]/entrenamientos'>) => <Suspense fallback={<PageSkeleton />}><AthletePlanData params={params} searchParams={searchParams} /></Suspense>
export default Page
