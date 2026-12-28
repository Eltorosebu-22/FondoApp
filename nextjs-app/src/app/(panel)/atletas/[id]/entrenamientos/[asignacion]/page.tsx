import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { PageSkeleton } from '@/packages/ui/Layout'
import { BuilderData } from '@/packages/components/builder/BuilderData'

export const metadata: Metadata = { title: texts('builder')('adjustTitle') }
const Page = ({ params }: PageProps<'/atletas/[id]/entrenamientos/[asignacion]'>) => <Suspense fallback={<PageSkeleton />}><BuilderData mode="assignment" id={params.then((p) => p.asignacion)} /></Suspense>
export default Page
