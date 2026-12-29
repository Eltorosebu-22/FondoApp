import Image from 'next/image'
import { texts } from '@/packages/i18n/server'
import { ButtonLink } from '@/packages/ui/Button'
import { Phone } from './Phone'
import { SiteHeader } from './SiteHeader'

export const Hero = () => {
  const t = texts('landing')
  return (
    <section className="on-night relative flex h-[844px] flex-col overflow-hidden bg-night text-white lg:h-[760px]">
      <Image src="/marca/inicio/portada.webp" alt="" fill preload sizes="100vw" className="object-cover object-[50%_26%]" />
      <div className="absolute inset-0 bg-night/80 lg:bg-transparent lg:bg-linear-[90deg,rgb(14_22_56/.94)_0%,rgb(14_22_56/.82)_46%,rgb(14_22_56/.25)_100%]" />
      <SiteHeader />
      <div className="relative mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-9 px-5 pt-6 lg:flex-row lg:items-center lg:justify-between lg:pt-0">
        <div className="flex flex-col gap-5 lg:gap-6">
          <h1 className="text-[40px] leading-[42px] lg:text-[68px] lg:leading-[73px]"><span className="block">{t('hero.title1')}</span> <span className="block">{t('hero.title2')}</span> <span className="block">{t('hero.title3')}</span></h1>
          <p className="max-w-[36ch] text-[18px] leading-[27px] lg:text-[21px] lg:leading-8">{t('hero.text')}</p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/crear-cuenta" prefetch={false} tone="now" className="flex-1 lg:min-h-[60px] lg:flex-none">{t('hero.start')}</ButtonLink>
            <ButtonLink href="#atletas" tone="onColor" className="flex-1 lg:min-h-[60px] lg:flex-none">{t('hero.athlete')}</ButtonLink>
          </div>
        </div>
        <Phone name="atleta-hoy" eager className="w-[290px] self-center lg:mt-9 lg:mr-8 lg:w-[336px] lg:self-start" />
      </div>
    </section>
  )
}
