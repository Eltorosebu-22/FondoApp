import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { Skeleton } from '@/packages/ui/Layout'
import { LoginForm } from './LoginForm'

export const metadata: Metadata = { title: texts('auth')('login.title') }
const Page = () => <Suspense fallback={<Skeleton className="h-80" />}><LoginForm /></Suspense>
export default Page
