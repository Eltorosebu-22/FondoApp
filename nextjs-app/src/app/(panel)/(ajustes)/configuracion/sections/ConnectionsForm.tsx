'use client'

import { useTranslations } from 'next-intl'
import type { useSettingsStore } from '@/packages/hooks/useStore/useSettingsStore'
import { TextField } from '@/packages/ui/Field'
import { SectionForm } from './SectionForm'
import { useDraft } from './useDraft'

const isLink = (url: string) => !url || /^https:\/\/[^\s]+\.[^\s]+$/.test(url)
export const ConnectionsForm = ({ store }: { store: ReturnType<typeof useSettingsStore> }) => {
  const t = useTranslations('settings.connections')
  const { form, isDirty, set, reset } = useDraft(store.settings.contact)
  const bad = (url: string) => (isLink(url) ? '' : t('badLink'))
  return (
    <SectionForm title={t('title')} note={t('note')} isDirty={isDirty} isWrong={!isLink(form.videoRoomUrl) || !isLink(form.bookingUrl)} isSaving={store.isSaving} onDiscard={reset} onSave={async () => { if (await store.startContact(form)) reset() }}>
      <TextField label={t('room')} hint={t('roomHint')} type="url" maxLength={500} error={bad(form.videoRoomUrl)} value={form.videoRoomUrl} onChange={(e) => set({ videoRoomUrl: e.target.value.trim() })} />
      <TextField label={t('booking')} hint={t('bookingHint')} type="url" maxLength={500} error={bad(form.bookingUrl)} value={form.bookingUrl} onChange={(e) => set({ bookingUrl: e.target.value.trim() })} />
    </SectionForm>
  )
}
