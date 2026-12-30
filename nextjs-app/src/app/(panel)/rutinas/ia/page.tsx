import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { AiWorkoutData } from './AiWorkoutData'

export const metadata: Metadata = { title: texts('builder')('ai.title') }
const Page = () => <Suspense fallback={<PageSkeleton />}><AiWorkoutData /></Suspense>
export default Page
