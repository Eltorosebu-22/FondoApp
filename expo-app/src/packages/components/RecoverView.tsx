import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSessionStore } from '../hooks/useStore/useSessionStore'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Note, Page } from '../ui/Layout'
import { CodeField } from './CodeField'

export const RecoverView = () => {
  const { t } = useTranslation()
  const { isSaving, error, isProven, startRecovery, startReset } = useSessionStore()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [isSent, setIsSent] = useState(false)
  const to = email.trim()
  if (!isSent) return (
    <Page title={t('recover.title')} text={t('recover.text')}>
      <Field label={t('login.email')} value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" />
      {error !== '' && <Note tone="err" text={error} />}
      <Button label={t('recover.submit')} busy={isSaving} disabled={!to.includes('@')} onPress={async () => setIsSent(await startRecovery(to))} />
    </Page>
  )
  return (
    <Page title={t('signup.codeTitle')} text={t('recover.codeText', { email: to })}>
      {!isProven && <CodeField value={code} onChange={setCode} />}
      <Field label={t('recover.password')} hint={t('signup.hint')} hidden value={password} onChangeText={setPassword} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" />
      {error !== '' && <Note tone="err" text={error} />}
      <Button label={t('recover.save')} busy={isSaving} disabled={(!isProven && code.length !== 6) || password.length < 8} onPress={() => startReset(to, code, password)} />
      {!isProven && <Button tone="text" label={t('signup.resend')} onPress={() => { setIsSent(false); setCode('') }} />}
    </Page>
  )
}
