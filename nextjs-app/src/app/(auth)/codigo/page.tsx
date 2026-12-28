import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { Skeleton } from '@/packages/ui/Layout'
import { CodeForm } from './CodeForm'

export const metadata: Metadata = { title: texts('auth')('code.title') }
const Page = () => <Suspense fallback={<Skeleton className="h-80" />}><CodeForm /></Suspense>
export default Page
