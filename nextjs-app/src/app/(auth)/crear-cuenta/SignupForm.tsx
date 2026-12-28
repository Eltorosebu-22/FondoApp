'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { useAuthStore } from '@/packages/hooks/useStore/useAuthStore'
import { Button } from '@/packages/ui/Button'
import { TextField } from '@/packages/ui/Field'
import { FormError } from '../components/FormParts'

export const SignupForm = () => {
  const t = useTranslations('auth')
  const { isSaving, error, startSignup } = useAuthStore()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [tried, setTried] = useState(false)
  const [sent, setSent] = useState(false)
  const wrong = {
    name: form.name.trim() ? '' : t('errors.name'),
    email: /^\S+@\S+\.\S+$/.test(form.email.trim()) ? '' : t('errors.email'),
    password: form.password.length >= 8 ? '' : t('errors.password'),
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (wrong.name || wrong.email || wrong.password) return
    if (await startSignup(form.name.trim(), form.email.trim(), form.password)) setSent(true)
  }
  const login = <Link href="/entrar" className="font-semibold text-primary underline underline-offset-4">{t('signup.login')}</Link>
  if (sent) return <div className="flex flex-col gap-4"><h1 className="text-[34px] leading-9">{t('signup.sentTitle')}</h1><p className="break-words">{t('signup.sent', { email: form.email.trim() })}</p>{login}</div>
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <h1 className="text-[34px] leading-9">{t('signup.title')}</h1>
      <TextField label={t('name')} autoComplete="name" maxLength={120} value={form.name} error={tried ? wrong.name : ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <TextField label={t('email')} type="email" autoComplete="email" value={form.email} error={tried ? wrong.email : ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <TextField label={t('password')} type="password" autoComplete="new-password" hint={t('passwordHint')} value={form.password} error={tried ? wrong.password : ''} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      {error && <FormError>{error}</FormError>}
      <Button type="submit" busy={isSaving}>{t('signup.submit')}</Button>
      <p className="text-mute">{t('signup.hasAccount')} {login}</p>
    </form>
  )
}
