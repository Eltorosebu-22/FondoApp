'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { DISCIPLINES } from '@/packages/constants/disciplines'
import { useProfileStore } from '@/packages/hooks/useStore/useProfileStore'
import type { Modality, ProfileFormInterface, ProfilePageInterface } from '@/packages/types/ProfileInterface'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { SelectField, TextArea, TextField } from '@/packages/ui/Field'
import { Crumbs } from '@/packages/ui/Crumbs'
import { Badge, PageHeader } from '@/packages/ui/Layout'
import { SettingRow } from '@/packages/ui/SettingRow'
import { slugOf } from '@/packages/utils/text'
import { Certifications } from './components/Certifications'
import { PhotoCard } from './components/PhotoCard'
import { ProfilePreview } from '@/packages/components/ProfilePreview'

export const ProfileClient = ({ initial }: { initial: ProfilePageInterface }) => {
  const t = useTranslations('profile')
  const disciplines = useTranslations('common.disciplines')
  const common = useTranslations('common')
  const store = useProfileStore(initial)
  const { profile, isBusy, startSave, startRequest } = store
  const [draft, setDraft] = useState<ProfileFormInterface | null>(null)
  const form = draft ?? profile.form
  const set = (part: Partial<ProfileFormInterface>) => setDraft({ ...form, ...part })
  const isDirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(profile.form)
  const missing = [!form.brand.trim() && t('brand'), !form.slug.trim() && t('slug'), !form.bio.trim() && t('bio'), !form.specialties.length && t('specialties')].filter(Boolean)
  const isPending = profile.request?.status === 'pending'
  const badSlug = form.slug !== '' && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.slug) ? t('badSlug') : form.slug && form.slug.length < 3 ? t('shortSlug') : ''
  const submit = async (e: FormEvent) => { e.preventDefault(); if (!badSlug && await startSave(form)) setDraft(null) }
  const ask = async () => { if (!isDirty || await startSave(form)) { setDraft(null); await startRequest() } }
  const status = profile.isListed ? <Badge tone="ok">{t(profile.hasPlan ? 'listed' : 'paused')}</Badge> : isPending ? <Badge tone="warn">{t('pending')}</Badge> : null
  return (
    <>
      <Crumbs href="/configuracion" parent={common('menu.settings')} current={t('title')} />
      <PageHeader title={t('title')} note={t('note')} actions={<>{status}{!profile.isListed && !isPending && (profile.hasPlan ? <Button busy={isBusy('request')} disabled={missing.length > 0 || Boolean(badSlug)} onClick={ask}>{t('ask')}</Button> : <ButtonLink href="/plan">{t('needPlan')}</ButtonLink>)}</>} />
      {profile.request?.status === 'rejected' && !profile.isListed && <section className="rounded-card bg-warn px-6 py-4 text-warn-ink"><strong>{t('rejected')}</strong><p>{profile.request.reason}</p></section>}
      {!profile.isListed && !isPending && missing.length > 0 && <p className="text-mute">{t('missing', { list: missing.join(', ').toLowerCase() })}</p>}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
            <form onSubmit={submit} className="flex flex-col gap-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label={t('brand')} maxLength={120} value={form.brand} onChange={(e) => set({ brand: e.target.value, ...(profile.form.slug || (form.slug && form.slug !== slugOf(form.brand)) ? {} : { slug: slugOf(e.target.value) }) })} />
                <TextField label={t('slug')} hint={t('slugHint')} maxLength={50} error={badSlug} value={form.slug} onChange={(e) => set({ slug: e.target.value.toLowerCase() })} />
              </div>
              <TextArea label={t('bio')} maxLength={2000} value={form.bio} onChange={(e) => set({ bio: e.target.value })} />
              <fieldset><legend className="pb-1.5 text-[14px] leading-5 font-semibold">{t('specialties')}</legend><div className="flex flex-wrap gap-2">{DISCIPLINES.map((d) => { const on = form.specialties.includes(d); return <button key={d} type="button" aria-pressed={on} onClick={() => set({ specialties: on ? form.specialties.filter((x) => x !== d) : [...form.specialties, d] })} className={`min-h-11 rounded-full px-[18px] text-[14px] font-bold ${on ? 'bg-primary text-on-primary' : 'bg-surface'}`}>{disciplines(d)}</button> })}</div></fieldset>
              <SettingRow icon="chat" title="WhatsApp" text={t('whatsappText')}><ButtonLink small tone="text" href="/configuracion?seccion=contacto">{t('photo.change')}</ButtonLink></SettingRow>
              <div className="grid gap-4 sm:grid-cols-3">
                <TextField label={t('years')} type="number" min={0} max={80} value={form.years ?? ''} onChange={(e) => set({ years: e.target.value === '' ? null : Number(e.target.value) })} />
                <TextField label={t('city')} maxLength={80} value={form.city} onChange={(e) => set({ city: e.target.value })} />
                <SelectField label={t('modality')} value={form.modality} onChange={(e) => set({ modality: e.target.value as Modality })}><option value="">{t('unset')}</option>{(['in_person', 'online', 'hybrid'] as const).map((m) => <option key={m} value={m}>{t(`modalities.${m}`)}</option>)}</SelectField>
              </div>
              <TextField label="Instagram" hint={t('instagramHint')} maxLength={31} pattern="@?[A-Za-z0-9._]+" value={form.instagram} onChange={(e) => set({ instagram: e.target.value })} />
              <TextArea label={t('methodology')} rows={3} maxLength={2000} value={form.methodology} onChange={(e) => set({ methodology: e.target.value })} />
              <TextArea label={t('education')} rows={3} maxLength={2000} value={form.education} onChange={(e) => set({ education: e.target.value })} />
              <TextArea label={t('sports')} rows={3} maxLength={2000} value={form.sports} onChange={(e) => set({ sports: e.target.value })} />
              <div className="flex flex-wrap items-center gap-2.5"><Button type="submit" tone="outline" busy={isBusy('profile')} disabled={!isDirty}>{t(isDirty ? 'save' : 'allSaved')}</Button>{isDirty && <Button tone="quiet" onClick={() => setDraft(null)}>{t('discard')}</Button>}</div>
            </form>
          <Certifications store={store} />
        </div>
        <aside className="flex flex-col gap-6"><ProfilePreview form={form} profile={profile} /><PhotoCard store={store} /></aside>
      </div>
    </>
  )
}
