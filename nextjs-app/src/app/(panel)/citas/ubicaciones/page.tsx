import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { PlacesData } from './PlacesData'

export const metadata: Metadata = { title: texts('appointments')('tabs.places') }
const Page = () => <Suspense fallback={<PageSkeleton />}><PlacesData /></Suspense>
export default Page
