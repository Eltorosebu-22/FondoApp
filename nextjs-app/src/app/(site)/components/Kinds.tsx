import { texts } from '@/packages/i18n/server'
import { NavIcon } from '@/packages/ui/NavIcon'

const KINDS = [['strength', 'exercises'], ['running', 'running'], ['hybrid', 'hybrid'], ['mobility', 'mobility'], ['functional', 'functional']] as const
export const Kinds = () => {
  const t = texts('landing')
  return (
    <section aria-label={t('kinds.label')} className="bg-now text-night">
      <ul className="mx-auto flex max-w-[1280px] flex-wrap justify-center gap-x-6 gap-y-3 px-5 py-[22px] lg:justify-between lg:py-[30px]">
        {KINDS.map(([key, icon]) => <li key={key} className="flex items-center gap-2.5 text-[18px] leading-7 font-bold lg:text-[22px]"><NavIcon name={icon} accent="#1B3FC4" size={30} />{t(`kinds.${key}`)}</li>)}
      </ul>
    </section>
  )
}
