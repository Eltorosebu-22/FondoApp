import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { CardData } from './CardData'

export const metadata: Metadata = { title: texts('plan')('card') }
const Page = () => <Suspense fallback={<PageSkeleton />}><CardData /></Suspense>
export default Page
