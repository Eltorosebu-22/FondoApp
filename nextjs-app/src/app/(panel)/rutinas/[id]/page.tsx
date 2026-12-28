import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { BuilderData } from '@/packages/components/builder/BuilderData'

export const metadata: Metadata = { title: texts('builder')('title') }
const Page = ({ params }: PageProps<'/rutinas/[id]'>) => <Suspense fallback={<PageSkeleton />}><BuilderData mode="workout" id={params.then((p) => p.id)} /></Suspense>
export default Page
