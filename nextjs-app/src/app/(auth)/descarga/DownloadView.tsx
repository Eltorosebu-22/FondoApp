'use client'

import { useTranslations } from 'next-intl'
import { LogoutButton } from '@/packages/components/LogoutButton'
import { ButtonLink } from '@/packages/ui/Button'

// Lo único que ve un atleta en la web (decidido por luis, 2026-12-28).
export const DownloadView = () => {
  const t = useTranslations('auth.download')
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[34px] leading-9">{t('title')}</h1>
      <p>{t('text')}</p><p className="rounded-field bg-surface px-4 py-3">{t('soon')}</p>
      <ButtonLink tone="outline" href="/bienvenida">{t('coach')}</ButtonLink>
      <LogoutButton />
    </div>
  )
}
