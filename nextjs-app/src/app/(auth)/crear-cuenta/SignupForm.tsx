'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { useAuthStore } from '@/packages/hooks/useStore/useAuthStore'
import { Button } from '@/packages/ui/Button'
import { CheckField, TextField } from '@/packages/ui/Field'
import { FormError } from '../components/FormParts'
import { NewPassword, focusFirstError, passwordOk } from '../components/NewPassword'
import { SentMail } from './SentMail'

const link = 'font-semibold text-link underline underline-offset-4'
export const SignupForm = () => {
  const t = useTranslations('auth')
  const store = useAuthStore()
  const { isSaving, error, startSignup } = store
  const [form, setForm] = useState({ name: '', email: '', password: '', repeat: '', terms: false })
  const [tried, setTried] = useState(false)
  const [sent, setSent] = useState(false)
  const set = (part: Partial<typeof form>) => setForm({ ...form, ...part })
  const email = form.email.trim()
  const wrong = { name: !form.name.trim(), email: !/^\S+@\S+\.\S+$/.test(email), terms: !form.terms }
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTried(true)
    if (wrong.name || wrong.email || wrong.terms || !passwordOk(form)) return focusFirstError(e.currentTarget)
    if (await startSignup(form.name.trim(), email, form.password)) setSent(true)
  }
  if (sent) return <SentMail email={email} store={store} onEdit={() => setSent(false)} />
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <div><h1 className="text-[34px] leading-9">{t('signup.title')}</h1><p className="pt-2 text-mute">{t('signup.text')}</p></div>
      <TextField label={t('name')} name="name" autoComplete="name" required maxLength={120} value={form.name} error={tried && wrong.name ? t('errors.name') : ''} onChange={(e) => set({ name: e.target.value })} />
      <TextField label={t('email')} name="email" type="email" autoComplete="email" required value={form.email} error={tried && wrong.email ? t('errors.email') : ''} onChange={(e) => set({ email: e.target.value })} />
      <NewPassword value={form} tried={tried} onType={set} />
      <CheckField
        checked={form.terms} onCheck={(terms) => set({ terms })} error={tried && wrong.terms ? t('errors.terms') : ''}
        label={t.rich('signup.terms', {
          terms: (text) => <Link href="/terminos" target="_blank" className={link}>{text}</Link>,
          privacy: (text) => <Link href="/privacidad" target="_blank" className={link}>{text}</Link>,
        })}
      />
      <p className="text-[14px] leading-5 text-mute">{t('signup.privacyNote')}</p>
      {error && <FormError>{error}</FormError>}
      <Button type="submit" busy={isSaving}>{t(isSaving ? 'signup.saving' : 'signup.submit')}</Button>
      <p className="text-mute">{t('signup.hasAccount')} <Link href="/entrar" className={link}>{t('signup.login')}</Link></p>
    </form>
  )
}
