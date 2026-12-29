import { texts } from '@/packages/i18n/server'
import { NavIcon } from '@/packages/ui/NavIcon'
import { Phone } from './Phone'

const POINTS = [['build', 'workouts'], ['assign', 'calendar'], ['review', 'athletes'], ['showcase', 'profile'], ['booking', 'appointments']] as const
export const CoachSection = () => {
  const t = texts('landing')
  return (
    <section id="coaches" className="mx-auto grid max-w-[1280px] scroll-mt-6 items-center gap-9 px-5 py-14 lg:grid-cols-2 lg:gap-20 lg:py-[110px]">
      <div className="flex flex-col gap-7 lg:gap-8">
        <h2 className="wide text-[34px] leading-9 lg:text-[48px] lg:leading-[52px]">{t('coach.title')}</h2>
        <ul className="flex flex-col gap-6 lg:gap-8">
          {POINTS.map(([key, icon]) => (
            <li key={key} className="flex gap-[18px]">
              <span className="flex size-[60px] shrink-0 items-center justify-center rounded-[18px] bg-surface"><NavIcon name={icon} accent="var(--primary)" size={32} /></span>
              <div><h3 className="text-[20px] leading-7 font-bold">{t(`coach.${key}`)}</h3><p className="pt-1 text-mute">{t(`coach.${key}Text`)}</p></div>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex h-[480px] justify-center gap-6 overflow-hidden rounded-[40px] bg-surface px-5 pt-10 lg:h-[620px] lg:pt-14">
        <Phone name="coach-hoy" className="w-[273px] self-start" />
        <Phone name="coach-rutina" className="mt-[70px] hidden w-[273px] self-start sm:block lg:hidden xl:block" />
      </div>
    </section>
  )
}
