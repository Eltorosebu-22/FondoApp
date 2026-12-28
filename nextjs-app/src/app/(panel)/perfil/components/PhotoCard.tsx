'use client'

import { useTranslations } from 'next-intl'
import { useRef } from 'react'
import type { useProfileStore } from '@/packages/hooks/useStore/useProfileStore'
import { Button } from '@/packages/ui/Button'
import { Card } from '@/packages/ui/Layout'
import { CoachPhoto } from '@/packages/components/CoachPhoto'

const TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const PhotoCard = ({ store }: { store: ReturnType<typeof useProfileStore> }) => {
  const t = useTranslations('profile.photo')
  const input = useRef<HTMLInputElement>(null)
  const { profile, isBusy, notify, startPhoto } = store
  const pick = (file?: File) => {
    if (input.current) input.current.value = ''
    if (!file) return
    if (!TYPES.includes(file.type) || file.size > 2_097_152) return notify(t('bad'))
    void startPhoto(file)
  }
  return (
    <Card title={t('title')} note={t('text')}>
      <div className="flex flex-wrap items-center gap-4">
        <CoachPhoto tenantId={profile.tenantId} at={profile.photoAt} name={profile.form.brand} size={88} />
        <input ref={input} type="file" accept={TYPES.join(',')} aria-label={t('pick')} className="sr-only" tabIndex={-1} onChange={(e) => pick(e.target.files?.[0])} />
        <div className="flex flex-wrap gap-2"><Button small tone="quiet" busy={isBusy('photo')} onClick={() => input.current?.click()}>{t(profile.photoAt ? 'change' : 'pick')}</Button>{profile.photoAt && <Button small tone="quiet" busy={isBusy('photo')} onClick={() => startPhoto(null)}>{t('remove')}</Button>}</div>
      </div>
    </Card>
  )
}
