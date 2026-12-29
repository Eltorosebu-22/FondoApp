import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { DoneData } from './DoneData'

export const metadata: Metadata = { title: texts('plan')('title') }
const Page = ({ searchParams }: PageProps<'/plan/listo'>) => <Suspense fallback={<PageSkeleton />}><DoneData searchParams={searchParams} /></Suspense>
export default Page
