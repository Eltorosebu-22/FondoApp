'use client'

import { useTranslations } from 'next-intl'
import { CoachPhoto } from '@/packages/components/CoachPhoto'
import { LogoutButton } from '@/packages/components/LogoutButton'
import type { useSettingsStore } from '@/packages/hooks/useStore/useSettingsStore'
import { ButtonLink } from '@/packages/ui/Button'
import { TextField } from '@/packages/ui/Field'
import { Rows, SettingRow } from '@/packages/ui/SettingRow'
import { SectionForm } from './SectionForm'
import { useDraft } from './useDraft'

export const AccountForm = ({ store }: { store: ReturnType<typeof useSettingsStore> }) => {
  const t = useTranslations('settings.account')
  const { account, photo } = store.settings
  const { form, isDirty, set, reset } = useDraft(account)
  return (
    <SectionForm title={t('title')} note={t('note')} isDirty={isDirty} isSaving={store.isSaving} onDiscard={reset} onSave={async () => { if (await store.startAccount(form)) reset() }}>
      <div className="flex items-center gap-4"><CoachPhoto tenantId={photo.tenantId} at={photo.at} name={account.name} size={76} /><ButtonLink small tone="outline" href="/perfil">{t(photo.at ? 'changePhoto' : 'addPhoto')}</ButtonLink></div>
      <div className="grid items-start gap-x-5 gap-y-4 sm:grid-cols-2">
        <TextField label={t('name')} required pattern=".*\S.*" maxLength={120} autoComplete="name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
        <TextField label={t('brand')} hint={t('brandHint')} required pattern=".*\S.*" maxLength={120} value={form.brand} onChange={(e) => set({ brand: e.target.value })} />
        <TextField label={t('email')} type="email" disabled value={form.email} />
        <TextField label={t('city')} maxLength={80} value={form.city} onChange={(e) => set({ city: e.target.value })} />
      </div>
      <Rows><SettingRow title={t('logout')} text={t('logoutText')}><LogoutButton tone="outline" small /></SettingRow></Rows>
    </SectionForm>
  )
}
