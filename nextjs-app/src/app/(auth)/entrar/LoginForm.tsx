'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { useAuthStore } from '@/packages/hooks/useStore/useAuthStore'
import { Button } from '@/packages/ui/Button'
import { PasswordField, TextField } from '@/packages/ui/Field'
import { ownPath } from '@/packages/utils/navigation'
import { FormError, Notice } from '../components/FormParts'

export const LoginForm = () => {
  const t = useTranslations('auth')
  const params = useSearchParams()
  const { isSaving, error, startLogin } = useAuthStore()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const notice = params.get('aviso')
  const next = ownPath(params.get('volver'))
  const submit = (e: FormEvent) => { e.preventDefault(); void startLogin(email.trim(), password, next) }
  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <h1 className="text-[34px] leading-9">{t('login.title')}</h1>
      {notice === 'confirmado' && <Notice>{t('login.confirmed')}</Notice>}
      {notice === 'enlace' && !error && <FormError>{t('errors.link')}</FormError>}
      <TextField label={t('email')} type="email" name="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <PasswordField label={t('password')} name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <FormError>{error}</FormError>}
      <Button type="submit" busy={isSaving}>{t('login.submit')}</Button>
      <Link href="/olvide" className="self-start font-semibold text-primary underline underline-offset-4">{t('login.forgot')}</Link>
      <p className="text-mute">{t('login.noAccount')} <Link href="/crear-cuenta" className="font-semibold text-primary underline underline-offset-4">{t('login.create')}</Link></p>
    </form>
  )
}
