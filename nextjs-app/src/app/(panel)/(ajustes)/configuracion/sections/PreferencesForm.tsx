'use client'

import { useTranslations } from 'next-intl'
import type { useSettingsStore } from '@/packages/hooks/useStore/useSettingsStore'
import { TIMEZONES } from '@/packages/constants/timezones'
import { Chips, SelectField } from '@/packages/ui/Field'
import { SectionForm } from './SectionForm'
import { useDraft } from './useDraft'

export const PreferencesForm = ({ store }: { store: ReturnType<typeof useSettingsStore> }) => {
  const t = useTranslations('settings.preferences')
  const { form, isDirty, set, reset } = useDraft(store.settings.preferences)
  const zones = TIMEZONES.some(([value]) => value === form.timezone) ? TIMEZONES : [...TIMEZONES, [form.timezone, form.timezone] as const]
  const title = (text: string) => <p className="pb-1.5 text-[14px] leading-5 font-semibold">{text}</p>
  return (
    <SectionForm title={t('title')} note={t('note')} isDirty={isDirty} isSaving={store.isSaving} onDiscard={reset} onSave={async () => { if (await store.startPreferences(form)) reset() }}>
      <div>{title(t('weight'))}<Chips label={t('weight')} value={form.weight} onPick={(weight) => set({ weight })} options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} /><p className="pt-1.5 text-[14px] text-mute">{t('example', { value: form.weight === 'kg' ? '100 kg' : '220.5 lb' })}</p></div>
      <div>{title(t('distance'))}<Chips label={t('distance')} value={form.distance} onPick={(distance) => set({ distance })} options={[{ value: 'km', label: 'km' }, { value: 'mi', label: 'mi' }]} /></div>
      <div>{title(t('week'))}<Chips label={t('week')} value={form.weekStart} onPick={(weekStart) => set({ weekStart })} options={[{ value: 'monday', label: t('monday') }, { value: 'sunday', label: t('sunday') }]} /></div>
      <SelectField label={t('timezone')} hint={t('timezoneHint')} value={form.timezone} onChange={(e) => set({ timezone: e.target.value })}>{zones.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
    </SectionForm>
  )
}
