'use client'

import { useTranslations } from 'next-intl'
import type { useSettingsStore } from '@/packages/hooks/useStore/useSettingsStore'
import { Chips, SelectField, TextArea, TextField } from '@/packages/ui/Field'
import { SectionForm } from './SectionForm'
import { useDraft } from './useDraft'

const PREFIXES = ['52', '1', '34', '57', '54'] as const
export const ContactForm = ({ store }: { store: ReturnType<typeof useSettingsStore> }) => {
  const t = useTranslations('settings.contact')
  const { form, isDirty, set, reset } = useDraft(store.settings.contact)
  const digits = form.whatsapp.replace(/\D/g, '')
  const prefix = PREFIXES.find((p) => digits.startsWith(p)) ?? '52'
  const number = digits.startsWith(prefix) ? digits.slice(prefix.length) : digits
  const setPhone = (p: string, n: string) => set({ whatsapp: n ? `+${p}${n}` : '' })
  const wrong = number && number.length !== (prefix === '34' ? 9 : 10) ? t('badPhone', { count: prefix === '34' ? 9 : 10 }) : ''
  return (
    <SectionForm title={t('title')} note={t('note')} isDirty={isDirty} isWrong={Boolean(wrong)} isSaving={store.isSaving} onDiscard={reset} onSave={async () => { if (await store.startContact(form)) reset() }}>
      <div className="grid grid-cols-[150px_minmax(0,1fr)] gap-3">
        <SelectField label={t('country')} value={prefix} onChange={(e) => setPhone(e.target.value, number)}>{PREFIXES.map((p) => <option key={p} value={p}>{t(`countries.${p}`)}</option>)}</SelectField>
        <TextField label="WhatsApp" type="tel" inputMode="numeric" error={wrong} value={number} onChange={(e) => setPhone(prefix, e.target.value.replace(/\D/g, '').slice(0, 12))} />
      </div>
      <div><p className="pb-1.5 text-[14px] leading-5 font-semibold">{t('who')}</p><Chips label={t('who')} value={form.visibility} onPick={(visibility) => set({ visibility })} options={(['athletes', 'public', 'nobody'] as const).map((v) => ({ value: v, label: t(`visibility.${v}`) }))} /></div>
      <TextArea label={t('greeting')} rows={2} maxLength={300} value={form.greeting} onChange={(e) => set({ greeting: e.target.value })} />
      <TextField label={t('hours')} hint={t('hoursHint')} maxLength={120} value={form.replyHours} onChange={(e) => set({ replyHours: e.target.value })} />
      <TextField label={t('email')} type="email" maxLength={254} value={form.email} onChange={(e) => set({ email: e.target.value })} />
    </SectionForm>
  )
}
