import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Linking, View } from 'react-native'
import { PRIVACY_URL, TERMS_URL } from '../constants/legal'
import { useAccountStore } from '../hooks/useStore/useAccountStore'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useQueueStore } from '../hooks/useStore/useQueueStore'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import { Button } from '../ui/Button'
import { Choice, Field } from '../ui/Field'
import { Note, Page, Row } from '../ui/Layout'
import { Text } from '../ui/Text'
import { goBack } from '../utils/navigation'

export const PrivacyView = () => {
  const { t } = useTranslation()
  const { plan } = usePlanStore()
  const { error, startConsent } = useAccountStore()
  const consent = plan?.consent ?? null
  return (
    <Page title={t('account.privacy')}>
      <Choice label={t('consent.setting')} value={consent === null ? null : consent ? 'yes' : 'no'} options={[{ value: 'yes', label: t('consent.yesShort') }, { value: 'no', label: t('consent.noShort') }]} onChange={(v) => { if ((v === 'yes') !== consent) startConsent(v === 'yes') }} />
      <Text kind="small" tone="mute">{t(consent === null ? 'consent.unset' : 'consent.onText')}</Text>
      <Text kind="small" tone="mute">{t('consent.text')}</Text>
      {error !== '' && <Note tone="err" text={error} />}
      <View>
        <Row icon="lock" title={t('privacy.password')} text={t('privacy.passwordText')} onPress={() => router.push('/cuenta/clave')} />
        <Row icon="content" title={t('privacy.terms')} text={t('signup.readTerms')} onPress={() => Linking.openURL(TERMS_URL)} />
        <Row icon="content" title={t('privacy.notice')} text={t('signup.readPrivacy')} onPress={() => Linking.openURL(PRIVACY_URL)} />
        <Row icon="profile" title={t('privacy.close')} text={t('privacy.closeText')} onPress={() => router.push('/cuenta/cerrar')} />
      </View>
    </Page>
  )
}

export const PasswordView = () => {
  const { t } = useTranslation()
  const { isSaving, isSaved, error, startPassword } = useAccountStore()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  return (
    <Page title={t('privacy.password')}>
      <Field label={t('privacy.current')} hidden value={current} onChangeText={setCurrent} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password" />
      <Field label={t('privacy.new')} hint={t('signup.hint')} hidden value={next} onChangeText={setNext} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" />
      {error !== '' && <Note tone="err" text={error} />}
      {isSaved && !next && <Note text={t('privacy.changed')} />}
      <Button label={t('account.save')} busy={isSaving} disabled={!current || next.length < 8} onPress={async () => { if (await startPassword(current, next)) { setCurrent(''); setNext('') } }} />
    </Page>
  )
}

export const CloseView = () => {
  const { t } = useTranslation()
  const { pending } = useQueueStore()
  const { training } = useTrainingStore()
  const { isSaving, error, startClose } = useAccountStore()
  return (
    <Page title={t('closing.title')}>
      {(['now', 'days', 'after'] as const).map((k) => <View key={k}><Text kind="subtitle" role="heading">{t(`closing.${k}`)}</Text><Text>{t(`closing.${k}Text`)}</Text></View>)}
      {(pending.length > 0 || training) && <Note tone="err" text={t('closing.lose')} />}
      {error !== '' && <Note tone="err" text={error} />}
      <Button label={t('closing.no')} onPress={goBack} />
      <Button tone="soft" label={t('closing.yes')} busy={isSaving} onPress={startClose} />
    </Page>
  )
}
