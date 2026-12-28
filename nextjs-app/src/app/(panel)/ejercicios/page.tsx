import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { ExercisesData } from './ExercisesData'

export const metadata: Metadata = { title: texts('exercises')('title') }
const Page = () => <Suspense fallback={<PageSkeleton />}><ExercisesData /></Suspense>
export default Page
