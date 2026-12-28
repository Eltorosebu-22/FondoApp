import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { ProfileData } from './ProfileData'

export const metadata: Metadata = { title: texts('profile')('title') }
const Page = () => <Suspense fallback={<PageSkeleton />}><ProfileData /></Suspense>
export default Page
