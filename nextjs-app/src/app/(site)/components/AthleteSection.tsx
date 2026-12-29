import { texts } from '@/packages/i18n/server'
import { Icon } from '@/packages/ui/Icon'
import { Phone } from './Phone'

const POINTS = ['many', 'history', 'free'] as const
export const AthleteSection = () => {
  const t = texts('landing')
  return (
    <section id="atletas" className="mx-auto max-w-[1280px] scroll-mt-6 lg:px-5 lg:pb-[110px]">
      <div className="on-night grid gap-9 overflow-hidden bg-[#1B3FC4] px-5 pt-14 text-white lg:h-[560px] lg:grid-cols-2 lg:gap-10 lg:rounded-[40px] lg:px-[70px] lg:pt-[70px]">
        <div className="flex flex-col gap-[22px]">
          <h2 className="wide text-[34px] leading-9 lg:text-[48px] lg:leading-[52px]">{t('athlete.title')}</h2>
          <p className="max-w-[42ch] text-[18px] leading-7 lg:text-[20px] lg:leading-[30px]">{t('athlete.text')}</p>
          <ul className="flex flex-col gap-3 text-[18px] leading-[26px] font-semibold">
            {POINTS.map((key) => <li key={key} className="flex gap-3"><Icon name="check" className="mt-[3px] text-now" />{t(`athlete.${key}`)}</li>)}
          </ul>
          <p>{t('athlete.soon')}</p>
        </div>
        <div className="flex h-[440px] justify-center gap-6 lg:h-auto">
          <Phone name="atleta-serie" className="w-[290px] self-start" />
          <Phone name="atleta-terminar" className="mt-[70px] hidden w-[290px] self-start sm:block lg:hidden xl:block" />
        </div>
      </div>
    </section>
  )
}
