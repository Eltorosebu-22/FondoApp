'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { PasswordField } from '@/packages/ui/Field'

export type PasswordPair = { password: string; repeat: string }
export const passwordOk = ({ password, repeat }: PasswordPair) => password.length >= 8 && password === repeat

// Contraseña nueva y su confirmación. Avisa al salir del campo, no mientras se escribe.
export const NewPassword = ({ value, tried, onType }: { value: PasswordPair; tried: boolean; onType: (part: Partial<PasswordPair>) => void }) => {
  const t = useTranslations('auth')
  const [left, setLeft] = useState({ password: false, repeat: false })
  const short = value.password.length < 8
  const showShort = short && (tried || (left.password && value.password !== ''))
  const showDifferent = value.password !== value.repeat && (tried || (left.repeat && value.repeat !== ''))
  return (
    <>
      <PasswordField label={t('password')} name="password" autoComplete="new-password" required hint={t(short ? 'passwordHint' : 'passwordOk')} value={value.password} error={showShort ? t('errors.password') : ''} onBlur={() => setLeft({ ...left, password: true })} onChange={(e) => onType({ password: e.target.value })} />
      <PasswordField label={t('repeat')} name="repeat" autoComplete="new-password" required hint={!short && value.password === value.repeat ? t('repeatOk') : undefined} value={value.repeat} error={showDifferent ? t('errors.repeat') : ''} onBlur={() => setLeft({ ...left, repeat: true })} onChange={(e) => onType({ repeat: e.target.value })} />
    </>
  )
}
// Lleva al primer campo con error, para no buscarlo.
export const focusFirstError = (form: HTMLFormElement) => requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
