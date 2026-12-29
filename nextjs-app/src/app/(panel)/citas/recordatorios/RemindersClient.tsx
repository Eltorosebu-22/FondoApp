'use client'

import { useTranslations } from 'next-intl'
import { useNoticeSettingsStore } from '@/packages/hooks/useStore/useNoticeSettingsStore'
import type { NoticeSettingsInterface } from '@/packages/types/SettingsInterface'
import { SelectField, Switch } from '@/packages/ui/Field'
import { Rows } from '@/packages/ui/SettingRow'
import { Card, HeaderNote } from '@/packages/ui/Layout'
import { ReminderPreview } from './ReminderPreview'

type Toggle = 'athlete_day_before' | 'athlete_before' | 'coach_morning' | 'coach_before' | 'coach_bookings' | 'coach_cancellations'
type Hours = 'athlete_before_hours' | 'coach_before_hours'

export const RemindersClient = ({ initial }: { initial: NoticeSettingsInterface }) => {
  const t = useTranslations('booking.reminders')
  const { settings, isSaving, startChange } = useNoticeSettingsStore(initial)
  const toggle = (key: Toggle) => <Switch label={t(`${key}.title`)} hint={t(`${key}.text`)} checked={settings[key]} busy={isSaving} onToggle={(on) => startChange({ [key]: on })} />
  const hours = (key: Hours) => <div className="py-3"><SelectField label={t('howLong')} disabled={isSaving} value={settings[key]} onChange={(e) => startChange({ [key]: Number(e.target.value) })}>{[1, 2, 3, 6, 12].map((n) => <option key={n} value={n}>{t('hours', { count: n })}</option>)}</SelectField></div>
  return (
    <>
    <HeaderNote>{t('text')}</HeaderNote>
    <div className="grid items-start gap-6 md:grid-cols-2 xl:grid-cols-[1fr_1fr_300px]">
      <Card title={t('athlete')} note={t('athleteText')}>
        <Rows>{toggle('athlete_day_before')}{toggle('athlete_before')}{settings.athlete_before && hours('athlete_before_hours')}</Rows>
        <p className="border-t border-surface pt-3 text-mute">{t('always')}</p>
      </Card>
      <Card title={t('you')} note={t('youText')}>
        <Rows>{toggle('coach_morning')}{toggle('coach_before')}{settings.coach_before && hours('coach_before_hours')}{toggle('coach_bookings')}{toggle('coach_cancellations')}</Rows>
      </Card>
      <ReminderPreview settings={settings} />
    </div>
    </>
  )
}
