'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { useAuthStore } from '@/packages/hooks/useStore/useAuthStore'
import { Button } from '@/packages/ui/Button'
import { TextField } from '@/packages/ui/Field'
import { FormError } from '../components/FormParts'

export const ForgotForm = () => {
  const t = useTranslations('auth')
  const { isSaving, error, startRecovery } = useAuthStore()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const submit = async (e: FormEvent) => { e.preventDefault(); if (await startRecovery(email.trim())) setSent(true) }
  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <h1 className="text-[34px] leading-9">{sent ? t('forgot.sentTitle') : t('forgot.title')}</h1>
      <p className="break-words text-mute">{sent ? t('forgot.sent', { email: email.trim() }) : t('forgot.text')}</p>
      {!sent && <TextField label={t('email')} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}
      {error && <FormError>{error}</FormError>}
      {!sent && <Button type="submit" busy={isSaving}>{t('forgot.submit')}</Button>}
      <Link href="/entrar" className="self-start font-semibold text-primary underline underline-offset-4">{t('forgot.back')}</Link>
    </form>
  )
}
