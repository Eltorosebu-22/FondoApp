import { useTranslations } from 'next-intl'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { NoticeSettingsInterface } from '@/packages/types/SettingsInterface'
import { firstName } from '@/packages/utils/text'

// Muestra con los mismos textos que manda la base. Solo salen los avisos prendidos.
export const ReminderPreview = ({ settings }: { settings: NoticeSettingsInterface }) => {
  const t = useTranslations('booking.reminders')
  const name = firstName(useSessionStore().session?.name ?? '')
  const samples = [settings.athlete_day_before && 'day', settings.athlete_before && 'soon', 'changed'].filter((x): x is 'day' | 'soon' | 'changed' => Boolean(x))
  return (
    <section className="flex flex-col gap-3 rounded-card border border-surface bg-night p-4 pt-5 text-white">
      <h2 className="pb-1 text-center text-[16px]! font-normal!">{t('preview')}</h2>
      {samples.map((key) => (
        <div key={key} className="rounded-[20px] bg-white p-4 text-night">
          <p className="flex items-center gap-2.5 pb-2 text-[14px] leading-5"><span aria-hidden="true" className="flex size-7 items-center justify-center rounded-lg bg-primary"><svg viewBox="0 0 24 20" width="16" height="14"><path d="M12 1l11 18H1z" fill="#fff" /></svg></span><span className="flex-1">Afondo</span><span className="text-[#56607f]">{t(`samples.${key}.at`)}</span></p>
          <strong className="block">{t(`samples.${key}.title`, { name })}</strong><p>{t(`samples.${key}.text`)}</p>
        </div>
      ))}
    </section>
  )
}
