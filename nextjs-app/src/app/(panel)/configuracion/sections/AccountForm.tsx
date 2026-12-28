'use client'

import { useTranslations } from 'next-intl'
import type { useSettingsStore } from '@/packages/hooks/useStore/useSettingsStore'
import { TextField } from '@/packages/ui/Field'
import { SectionForm } from './SectionForm'
import { useDraft } from './useDraft'

export const AccountForm = ({ store }: { store: ReturnType<typeof useSettingsStore> }) => {
  const t = useTranslations('settings.account')
  const { form, isDirty, set, reset } = useDraft(store.settings.account)
  return (
    <SectionForm title={t('title')} note={t('note')} isDirty={isDirty} isSaving={store.isSaving} onDiscard={reset} onSave={async () => { if (await store.startAccount(form)) reset() }}>
      <TextField label={t('name')} required pattern=".*\S.*" maxLength={120} autoComplete="name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
      <TextField label={t('brand')} hint={t('brandHint')} required pattern=".*\S.*" maxLength={120} value={form.brand} onChange={(e) => set({ brand: e.target.value })} />
      <TextField label={t('city')} maxLength={80} value={form.city} onChange={(e) => set({ city: e.target.value })} />
      <TextField label={t('email')} type="email" disabled value={form.email} />
    </SectionForm>
  )
}
