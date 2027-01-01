import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Linking } from 'react-native'
import { PRIVACY_URL, TERMS_URL } from '../constants/legal'
import { useSessionStore } from '../hooks/useStore/useSessionStore'
import { Button } from '../ui/Button'
import { CheckField, Field } from '../ui/Field'
import { Note, Page } from '../ui/Layout'
import { Text } from '../ui/Text'
import { CodeField } from './CodeField'

export const SignupView = () => {
  const { t } = useTranslation()
  // Quien no había confirmado llega aquí con su correo, directo al código.
  const { correo = '' } = useLocalSearchParams<{ correo?: string }>()
  const { isSaving, error, startSignup, startConfirm, startResend } = useSessionStore()
  const [name, setName] = useState('')
  const [email, setEmail] = useState(correo)
  const [password, setPassword] = useState('')
  const [isAdult, setIsAdult] = useState(false)
  const [code, setCode] = useState('')
  const [isSent, setIsSent] = useState(correo !== '')
  const [isResent, setIsResent] = useState(false)
  const to = email.trim()
  const isReady = name.trim() !== '' && /^\S+@\S+\.\S+$/.test(to) && password.length >= 8 && isAdult
  const confirm = () => { setIsResent(false); if (code.length === 6 && !isSaving) startConfirm(to, code) }
  if (isSent) return (
    <Page title={t('signup.codeTitle')} text={t('signup.codeText', { email: to })}>
      <CodeField value={code} onChange={setCode} onDone={confirm} />
      {error !== '' && <Note tone="err" text={error} />}
      {isResent && <Note text={t('signup.resent')} />}
      <Button label={t('signup.confirm')} busy={isSaving} disabled={code.length !== 6} onPress={confirm} />
      <Text kind="small" tone="mute">{t('signup.spam')}</Text>
      <Button tone="soft" label={t('signup.resend')} disabled={isSaving} onPress={async () => { setCode(''); setIsResent(await startResend(to)) }} />
      <Button tone="text" label={t('signup.other')} onPress={() => { setIsSent(false); setCode('') }} />
      <Button tone="text" label={t('login.title')} onPress={() => router.dismissTo('/entrar')} />
    </Page>
  )
  return (
    <Page title={t('signup.title')} text={t('signup.text')}>
      <Field label={t('signup.name')} value={name} onChangeText={setName} maxLength={120} autoComplete="name" textContentType="name" />
      <Field label={t('login.email')} value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" />
      <Field label={t('login.password')} hint={t('signup.hint')} hidden value={password} onChangeText={setPassword} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" />
      <CheckField label={t('signup.terms')} checked={isAdult} onCheck={setIsAdult} />
      <Button tone="text" label={t('signup.readTerms')} onPress={() => Linking.openURL(TERMS_URL)} />
      <Button tone="text" label={t('signup.readPrivacy')} onPress={() => Linking.openURL(PRIVACY_URL)} />
      {error !== '' && <Note tone="err" text={error} />}
      <Button label={t('signup.submit')} busy={isSaving} disabled={!isReady} onPress={async () => setIsSent(await startSignup(name.trim(), to, password))} />
    </Page>
  )
}
