'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useAuthStore } from '@/packages/hooks/useStore/useAuthStore'
import { Button } from '@/packages/ui/Button'
import { ConfirmDialog } from '@/packages/ui/Dialog'

export const LogoutButton = ({ tone = 'quiet', small }: { tone?: 'quiet' | 'outline' | 'onColor'; small?: boolean }) => {
  const t = useTranslations('common.logout')
  const { isSaving, error, startLogout } = useAuthStore()
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Button tone={tone} small={small} onClick={() => setAsking(true)}>{t('action')}</Button>
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} title={t('title')} text={<><p>{t('text')}</p>{error && <p role="alert" className="pt-2 text-err-ink">{error}</p>}</>} confirm={t('confirm')} keep={t('stay')} tone="primary" busy={isSaving} onConfirm={() => startLogout()} />
    </>
  )
}
