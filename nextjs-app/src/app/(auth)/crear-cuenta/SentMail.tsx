'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import type { useAuthStore } from '@/packages/hooks/useStore/useAuthStore'
import { Button } from '@/packages/ui/Button'
import { FormError, Notice } from '../components/FormParts'

const WAIT = 60
export const SentMail = ({ email, store, onEdit }: { email: string; store: ReturnType<typeof useAuthStore>; onEdit: () => void }) => {
  const t = useTranslations('auth.signup')
  const [left, setLeft] = useState(WAIT)
  const [again, setAgain] = useState(false)
  useEffect(() => {
    if (left <= 0) return
    const timer = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(timer)
  }, [left])
  const resend = async () => { setAgain(false); if (await store.startResend(email)) setAgain(true); setLeft(WAIT) }
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[34px] leading-9">{t('sentTitle')}</h1>
      <p className="break-words">{t('sent', { email })}</p><p className="text-mute">{t('spam')}</p>
      {again && <Notice>{t('resent')}</Notice>}
      {store.error && <FormError>{store.error}</FormError>}
      <Button tone="outline" busy={store.isSaving} disabled={left > 0} onClick={resend}>{left > 0 ? t('resendIn', { count: left }) : t('resend')}</Button>
      <Button tone="quiet" onClick={onEdit}>{t('otherEmail')}</Button>
      <Link href="/entrar" className="self-start font-semibold text-primary underline underline-offset-4">{t('login')}</Link>
    </div>
  )
}
