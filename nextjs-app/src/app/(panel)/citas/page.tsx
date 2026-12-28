import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { AgendaData } from './AgendaData'

export const metadata: Metadata = { title: texts('appointments')('title') }
const Page = ({ searchParams }: PageProps<'/citas'>) => <Suspense fallback={<PageSkeleton />}><AgendaData week={searchParams.then((p) => p.semana)} /></Suspense>
export default Page
