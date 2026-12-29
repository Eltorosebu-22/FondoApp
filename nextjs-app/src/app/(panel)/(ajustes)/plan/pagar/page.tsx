import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { PayData } from './PayData'

export const metadata: Metadata = { title: texts('plan')('pay.title') }
const Page = ({ searchParams }: PageProps<'/plan/pagar'>) => <Suspense fallback={<PageSkeleton />}><PayData searchParams={searchParams} /></Suspense>
export default Page
