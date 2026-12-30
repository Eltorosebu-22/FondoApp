import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { BuilderData } from '@/packages/components/builder/BuilderData'

export const metadata: Metadata = { title: texts('programs')('dayTitle') }
const Page = ({ params }: PageProps<'/rutinas/programas/[id]/[dia]'>) => <Suspense fallback={<PageSkeleton />}><BuilderData mode="program" id={params.then((p) => p.dia)} /></Suspense>
export default Page
