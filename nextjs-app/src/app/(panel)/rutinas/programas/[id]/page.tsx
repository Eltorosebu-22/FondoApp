import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { ProgramData } from './ProgramData'

export const metadata: Metadata = { title: texts('programs')('editTitle') }
const Page = ({ params }: PageProps<'/rutinas/programas/[id]'>) => <Suspense fallback={<PageSkeleton />}><ProgramData id={params.then((p) => p.id)} /></Suspense>
export default Page
