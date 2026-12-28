import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { TypesData } from './TypesData'

export const metadata: Metadata = { title: texts('appointments')('tabs.types') }
const Page = () => <Suspense fallback={<PageSkeleton />}><TypesData /></Suspense>
export default Page
