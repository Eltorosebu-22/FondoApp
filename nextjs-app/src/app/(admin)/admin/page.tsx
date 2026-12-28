import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { AdminData } from './AdminData'

export const metadata: Metadata = { title: texts('admin')('title') }
const Page = () => <Suspense fallback={<PageSkeleton />}><AdminData /></Suspense>
export default Page
