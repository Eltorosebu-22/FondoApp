'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { TIMEZONES } from '@/packages/constants/timezones'
import type { useSettingsStore } from '@/packages/hooks/useStore/useSettingsStore'
import { useTheme } from '@/packages/hooks/useTheme'
import { Chips, SelectField } from '@/packages/ui/Field'
import { THEMES } from '@/packages/utils/theme'
import { SectionForm } from './SectionForm'
import { useDraft } from './useDraft'

const Group = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => <div><p className="pb-1.5 text-[14px] leading-5 font-semibold">{label}</p>{children}{hint && <p className="pt-1.5 text-[14px] leading-5 text-mute">{hint}</p>}</div>
export const PreferencesForm = ({ store }: { store: ReturnType<typeof useSettingsStore> }) => {
  const t = useTranslations('settings.preferences')
  const { form, isDirty, set, reset } = useDraft(store.settings.preferences)
  const { theme, setTheme } = useTheme()
  const zones = TIMEZONES.some(([value]) => value === form.timezone) ? TIMEZONES : [...TIMEZONES, [form.timezone, form.timezone] as const]
  return (
    <SectionForm title={t('title')} note={t('note')} isDirty={isDirty} isSaving={store.isSaving} onDiscard={reset} onSave={async () => { if (await store.startPreferences(form)) reset() }}>
      <div className="grid items-start gap-x-5 gap-y-5 sm:grid-cols-2">
        <Group label={t('weight')} hint={t('example', { value: form.weight === 'kg' ? '100 kg' : '220.5 lb' })}><Chips label={t('weight')} value={form.weight} onPick={(weight) => set({ weight })} options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} /></Group>
        <Group label={t('distance')}><Chips label={t('distance')} value={form.distance} onPick={(distance) => set({ distance })} options={[{ value: 'km', label: 'km' }, { value: 'mi', label: 'mi' }]} /></Group>
        <Group label={t('week')}><Chips label={t('week')} value={form.weekStart} onPick={(weekStart) => set({ weekStart })} options={[{ value: 'monday', label: t('monday') }, { value: 'sunday', label: t('sunday') }]} /></Group>
        <SelectField label={t('timezone')} hint={t('timezoneHint')} value={form.timezone} onChange={(e) => set({ timezone: e.target.value })}>{zones.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
      </div>
      <Group label={t('theme')} hint={t('themeHint')}><Chips label={t('theme')} value={theme} onPick={setTheme} options={THEMES.map((value) => ({ value, label: t(`themes.${value}`) }))} /></Group>
    </SectionForm>
  )
}
