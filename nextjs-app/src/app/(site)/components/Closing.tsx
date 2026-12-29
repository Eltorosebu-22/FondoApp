import Image from 'next/image'
import { texts } from '@/packages/i18n/server'
import { ButtonLink } from '@/packages/ui/Button'

export const Closing = () => {
  const t = texts('landing')
  return (
    <section className="on-night relative flex h-[340px] flex-col items-center justify-center gap-6 overflow-hidden bg-night px-5 text-center text-white lg:h-[400px]">
      <Image src="/marca/inicio/cierre.webp" alt="" fill sizes="100vw" className="object-cover object-[50%_60%]" />
      <div className="absolute inset-0 bg-night/78" />
      <h2 className="wide relative text-[36px] leading-10 lg:text-[56px] lg:leading-[60px]">{t('end.title')}</h2>
      <ButtonLink href="/crear-cuenta" prefetch={false} tone="now" className="relative lg:min-h-[60px]">{t('end.button')}</ButtonLink>
    </section>
  )
}
