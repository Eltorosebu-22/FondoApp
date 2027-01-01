import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useSessionStore } from '../hooks/useStore/useSessionStore'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Note, Pad, Screen } from '../ui/Layout'
import { Logo } from '../ui/NavIcon'
import { Text } from '../ui/Text'

export const LoginView = () => {
  const { t } = useTranslation()
  const { isSaving, error, needsCode, needsEmail, startLogin, startCode } = useSessionStore()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const isReady = needsCode ? code.length === 6 : email.includes('@') && password !== ''
  const submit = () => {
    if (!isReady || isSaving) return
    if (needsCode) startCode(code)
    else startLogin(email.trim(), password)
  }
  return (
    <Screen>
      <Pad gap={20}>
        <Logo />
        <Text kind="title">{t(needsCode ? 'login.codeTitle' : 'login.title')}</Text>
        <Text tone="mute">{t(needsCode ? 'login.codeText' : 'login.text')}</Text>
        {needsCode
          ? <Field key="code" label={t('login.code')} value={code} onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus onSubmitEditing={submit} />
          : <>
            <Field label={t('login.email')} value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" returnKeyType="next" />
            <Field label={t('login.password')} hidden value={password} onChangeText={setPassword} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
          </>}
        {error !== '' && <Note tone="err" text={error} />}
        <Button label={t('login.submit')} busy={isSaving} disabled={!isReady} onPress={submit} />
        {needsEmail && <Button tone="soft" label={t('login.writeCode')} onPress={() => router.push({ pathname: '/crear-cuenta', params: { correo: email.trim() } })} />}
        {!needsCode && <View><Button tone="text" label={t('login.forgot')} onPress={() => router.push('/recuperar')} /><Button tone="text" label={t('login.create')} onPress={() => router.push('/crear-cuenta')} /></View>}
      </Pad>
    </Screen>
  )
}
