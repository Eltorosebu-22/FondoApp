'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useNoticeSettingsStore } from '@/packages/hooks/useStore/useNoticeSettingsStore'
import type { NoticeSettingsInterface } from '@/packages/types/SettingsInterface'
import { Switch } from '@/packages/ui/Field'
import { Card } from '@/packages/ui/Layout'

export const NoticesForm = ({ initial }: { initial: NoticeSettingsInterface }) => {
  const t = useTranslations('settings.notices')
  const { settings, isSaving, startChange } = useNoticeSettingsStore(initial)
  return (
    <Card title={t('title')} note={t('note')}>
      {(['coach_requests', 'coach_workout_done', 'athlete_workouts'] as const).map((key) => <Switch key={key} label={t(`${key}.title`)} hint={t(`${key}.text`)} checked={settings[key]} disabled={isSaving} onToggle={(on) => startChange({ [key]: on })} />)}
      <p className="border-t border-surface pt-3 text-mute">{t('appointments')} <Link href="/citas/recordatorios" className="font-semibold text-primary underline underline-offset-4">{t('goAppointments')}</Link></p>
      <p className="pt-2 text-mute">{t('charges')}</p>
    </Card>
  )
}
