import type { Metadata } from 'next'
import { Suspense } from 'react'
import { texts } from '@/packages/i18n/server'
import { AthleteSection } from './components/AthleteSection'
import { CoachSection } from './components/CoachSection'
import { Closing } from './components/Closing'
import { Hero } from './components/Hero'
import { Kinds } from './components/Kinds'
import { PricesData } from './components/PricesData'

const t = texts('landing')
export const metadata: Metadata = {
  title: { absolute: t('meta.title') },
  description: t('meta.description'),
  openGraph: { title: t('meta.title'), description: t('meta.description'), locale: 'es_MX', type: 'website', siteName: 'Afondo' },
}

const Page = () => (
  <main id="contenido">
    <Hero />
    <Kinds />
    <CoachSection />
    <AthleteSection />
    <section id="precios" className="mx-auto flex max-w-[1280px] scroll-mt-6 flex-col gap-6 px-5 py-14 lg:gap-9 lg:pt-0 lg:pb-[110px]">
      <Suspense fallback={<div className="h-[420px] rounded-card bg-soft" />}><PricesData /></Suspense>
    </section>
    <Closing />
  </main>
)
export default Page
