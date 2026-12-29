'use client'

import { useTranslations } from 'next-intl'
import { useNoticeSettingsStore } from '@/packages/hooks/useStore/useNoticeSettingsStore'
import type { NoticeSettingsInterface } from '@/packages/types/SettingsInterface'
import { ButtonLink } from '@/packages/ui/Button'
import { Switch } from '@/packages/ui/Field'
import { Badge } from '@/packages/ui/Layout'
import { Rows, SettingRow } from '@/packages/ui/SettingRow'
import { SectionForm } from './SectionForm'
import { useDraft } from './useDraft'

const OPTIONS = ['coach_requests', 'coach_workout_done', 'athlete_workouts'] as const
export const NoticesForm = ({ initial }: { initial: NoticeSettingsInterface }) => {
  const t = useTranslations('settings.notices')
  const { settings, isSaving, startChange } = useNoticeSettingsStore(initial)
  const { form, isDirty, set, reset } = useDraft(settings)
  const save = async () => { if (await startChange(Object.fromEntries(OPTIONS.map((key) => [key, form[key]])))) reset() }
  return (
    <SectionForm title={t('title')} note={t('note')} isDirty={isDirty} isSaving={isSaving} onDiscard={reset} onSave={save}>
      <Rows>
        {OPTIONS.map((key) => <Switch key={key} label={t(`${key}.title`)} hint={t(`${key}.text`)} checked={form[key]} busy={isSaving} onToggle={(on) => set({ [key]: on })} />)}
        <SettingRow title={t('appointments.title')} text={t('appointments.text')}><ButtonLink small tone="outline" href="/citas/recordatorios">{t('appointments.action')}</ButtonLink></SettingRow>
        <SettingRow title={t('charges.title')} text={t('charges.text')}><Badge>{t('charges.always')}</Badge></SettingRow>
      </Rows>
    </SectionForm>
  )
}
