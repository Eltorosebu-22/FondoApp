import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { HomeData } from './HomeData'

export const metadata: Metadata = { title: texts('home')('title') }
const Page = () => <Suspense fallback={<PageSkeleton />}><HomeData /></Suspense>
export default Page
