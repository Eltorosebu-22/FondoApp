'use client'

import { useTranslations } from 'next-intl'
import type { Discipline } from '@/packages/constants/disciplines'
import { CoachPhoto } from '@/packages/components/CoachPhoto'
import type { ProfileFormInterface, ProfilePageInterface } from '@/packages/types/ProfileInterface'
import { Badge, Card } from '@/packages/ui/Layout'

export const ProfilePreview = ({ form, profile }: { form: ProfileFormInterface; profile: Pick<ProfilePageInterface, 'tenantId' | 'photoAt' | 'isVerified'> }) => {
  const t = useTranslations('profile')
  const common = useTranslations('common.disciplines')
  const facts = [...form.specialties.map((s) => common(s as Discipline)), form.years ? t('yearsText', { count: form.years }) : '', form.city, form.modality && t(`modalities.${form.modality}`)].filter(Boolean)
  return (
    <Card title={t('preview')}>
      <div className="flex flex-col gap-3 rounded-card bg-soft p-5">
        <div className="flex items-center gap-3"><CoachPhoto tenantId={profile.tenantId} at={profile.photoAt} name={form.brand} size={56} /><div className="min-w-0"><strong className="block break-words">{form.brand || t('brand')}</strong>{profile.isVerified && <Badge tone="ok">{t('verified')}</Badge>}</div></div>
        <p className="text-mute">{facts.join(', ')}</p>
        <p className="break-words whitespace-pre-line">{form.bio || t('noBio')}</p>
      </div>
    </Card>
  )
}
