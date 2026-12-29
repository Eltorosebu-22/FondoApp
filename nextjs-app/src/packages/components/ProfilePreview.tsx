'use client'

import { useTranslations } from 'next-intl'
import type { Discipline } from '@/packages/constants/disciplines'
import { CoverPhoto } from '@/packages/components/CoachPhoto'
import type { ProfileFormInterface, ProfilePageInterface } from '@/packages/types/ProfileInterface'
import { Badge } from '@/packages/ui/Layout'

export const ProfilePreview = ({ form, profile }: { form: ProfileFormInterface; profile: Pick<ProfilePageInterface, 'tenantId' | 'photoAt' | 'isVerified'> }) => {
  const t = useTranslations('profile')
  const common = useTranslations('common.disciplines')
  const facts = [...form.specialties.map((s) => common(s as Discipline)), form.years ? t('yearsText', { count: form.years }) : '', form.city, form.modality && t(`modalities.${form.modality}`)].filter(Boolean)
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-[16px]! leading-6! font-normal! text-mute">{t('preview')}</h2>
      <div className="relative flex min-h-[420px] flex-col items-start justify-end gap-3 overflow-hidden rounded-card border border-surface bg-night p-5 text-white">
        {profile.photoAt && <><CoverPhoto tenantId={profile.tenantId} at={profile.photoAt} /><span aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-night via-night/60 to-transparent" /></>}
        {profile.isVerified && <span className="relative"><Badge tone="ok">{t('verified')}</Badge></span>}
        <div className="relative max-w-full"><p className="title break-words">{form.brand || t('brand')}</p><p>{facts.join(', ')}</p></div>
      </div>
      <p className="px-1 pt-1 break-words whitespace-pre-line">{form.bio || t('noBio')}</p>
    </section>
  )
}
