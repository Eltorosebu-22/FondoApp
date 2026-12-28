import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { ContentData } from './ContentData'

export const metadata: Metadata = { title: texts('content')('title') }
const Page = () => <Suspense fallback={<PageSkeleton />}><ContentData /></Suspense>
export default Page
