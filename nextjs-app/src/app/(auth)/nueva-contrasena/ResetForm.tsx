'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { useAuthStore } from '@/packages/hooks/useStore/useAuthStore'
import { Button } from '@/packages/ui/Button'
import { FormError } from '../components/FormParts'
import { NewPassword, focusFirstError, passwordOk } from '../components/NewPassword'

export const ResetForm = () => {
  const t = useTranslations('auth')
  const { isSaving, error, startChangePassword } = useAuthStore()
  const [pair, setPair] = useState({ password: '', repeat: '' })
  const [tried, setTried] = useState(false)
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTried(true)
    if (passwordOk(pair)) void startChangePassword(pair.password)
    else focusFirstError(e.currentTarget)
  }
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <h1 className="text-[34px] leading-9">{t('reset.title')}</h1>
      <NewPassword value={pair} tried={tried} onType={(part) => setPair({ ...pair, ...part })} />
      {error && <FormError>{error}</FormError>}
      <Button type="submit" busy={isSaving}>{t('reset.submit')}</Button>
    </form>
  )
}
