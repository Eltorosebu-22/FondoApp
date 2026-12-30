import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { ProgramsData } from './ProgramsData'

export const metadata: Metadata = { title: texts('programs')('title') }
const Page = () => <Suspense fallback={<PageSkeleton />}><ProgramsData /></Suspense>
export default Page
