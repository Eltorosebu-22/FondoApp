'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { useAuthStore } from '@/packages/hooks/useStore/useAuthStore'
import { Button } from '@/packages/ui/Button'
import { TextField } from '@/packages/ui/Field'
import { FormError } from '../components/FormParts'

export const ResetForm = () => {
  const t = useTranslations('auth')
  const { isSaving, error, startChangePassword } = useAuthStore()
  const [password, setPassword] = useState('')
  const [tried, setTried] = useState(false)
  const submit = (e: FormEvent) => { e.preventDefault(); setTried(true); if (password.length >= 8) void startChangePassword(password) }
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <h1 className="text-[34px] leading-9">{t('reset.title')}</h1>
      <TextField label={t('password')} type="password" autoComplete="new-password" hint={t('passwordHint')} value={password} error={tried && password.length < 8 ? t('errors.password') : ''} onChange={(e) => setPassword(e.target.value)} />
      {error && <FormError>{error}</FormError>}
      <Button type="submit" busy={isSaving}>{t('reset.submit')}</Button>
    </form>
  )
}
