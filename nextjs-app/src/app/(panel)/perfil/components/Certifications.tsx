'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import type { useProfileStore } from '@/packages/hooks/useStore/useProfileStore'
import type { CertificationInterface } from '@/packages/types/ProfileInterface'
import { Button } from '@/packages/ui/Button'
import { ConfirmButton } from '@/packages/ui/ConfirmButton'
import { Dialog } from '@/packages/ui/Dialog'
import { TextField } from '@/packages/ui/Field'
import { Card } from '@/packages/ui/Layout'

const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
export const Certifications = ({ store }: { store: ReturnType<typeof useProfileStore> }) => {
  const t = useTranslations('profile.certs')
  const { profile, isBusy, startSaveCertification, startDeleteCertification, startOpenFile } = store
  const [form, setForm] = useState<CertificationInterface | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const isNew = !profile.certifications.some((c) => c.id === form?.id)
  const badFile = file && (!TYPES.includes(file.type) || file.size > 5_242_880) ? t('badFile') : ''
  const open = (c: CertificationInterface) => { setFile(null); setForm(c) }
  const submit = async (e: FormEvent) => { e.preventDefault(); if (form && !badFile && await startSaveCertification({ ...form, name: form.name.trim() }, file)) setForm(null) }
  return (
    <Card title={t('title')} note={t('text')} action={profile.certifications.length < 20 && <Button small tone="outline" icon="plus" onClick={() => open({ id: crypto.randomUUID(), name: '', issuer: '', year: null, hasFile: false })}>{t('add')}</Button>}>
      {!profile.certifications.length && <p className="text-mute">{t('empty')}</p>}
      <ul>{profile.certifications.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center gap-3 border-t border-surface py-3"><div className="min-w-0 flex-1 basis-48"><strong className="block break-words">{c.name}</strong><span className="text-mute">{[c.issuer, c.year].filter(Boolean).join(', ')}</span></div>
          {c.hasFile && <Button small tone="quiet" busy={isBusy('file')} onClick={() => startOpenFile(c.id)}>{t('see')}</Button>}<Button small tone="quiet" onClick={() => open(c)}>{t('edit')}</Button></li>
      ))}</ul>
      <Dialog open={form !== null} onClose={() => setForm(null)} title={isNew ? t('add') : t('editTitle')} note={t('private')}>
        {form && (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <TextField label={t('name')} required pattern=".*\S.*" maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <div className="grid grid-cols-[1fr_110px] gap-3"><TextField label={t('issuer')} maxLength={120} value={form.issuer} onChange={(e) => setForm({ ...form, issuer: e.target.value })} /><TextField label={t('year')} type="number" min={1950} max={2100} value={form.year ?? ''} onChange={(e) => setForm({ ...form, year: e.target.value ? Number(e.target.value) : null })} /></div>
            <TextField label={form.hasFile ? t('replace') : t('file')} hint={t('fileHint')} error={badFile} type="file" accept={TYPES.join(',')} className="py-3" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <div className="flex flex-wrap gap-2.5"><Button type="submit" className="flex-1" busy={isBusy('certification')}>{t('save')}</Button>{!isNew && <ConfirmButton label={t('remove')} title={t('removeTitle')} text={t('removeText', { name: form.name })} busy={isBusy('certification')} onConfirm={async () => { if (await startDeleteCertification(form)) setForm(null) }} />}</div>
          </form>
        )}
      </Dialog>
    </Card>
  )
}
