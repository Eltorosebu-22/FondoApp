import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useQueueStore } from '../hooks/useStore/useQueueStore'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import { useSessionStore } from '../hooks/useStore/useSessionStore'
import { Button, RoundButton } from '../ui/Button'
import { Avatar, Note, Pad, Screen } from '../ui/Layout'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { goBack } from '../utils/navigation'
import { JoinCoach } from './JoinCoach'

export const AccountView = () => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { user, isSaving, startLogout } = useSessionStore()
  const { plan } = usePlanStore()
  const { pending } = useQueueStore()
  const { training } = useTrainingStore()
  const [isAsking, setIsAsking] = useState(false)
  return (
    <Screen>
      <Pad gap={16}>
        <View style={{ marginLeft: -12 }}><RoundButton icon="left" label={t('back')} onPress={goBack} /></View>
        <Text kind="title">{t('account.title')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Avatar name={plan?.name || '·'} /><View style={{ flex: 1 }}><Text kind="strong">{plan?.name}</Text><Text kind="small" tone="mute">{user?.email}</Text></View></View>
        <Text kind="subtitle" role="heading">{t('account.coaches')}</Text>
        {plan?.coaches.length ? plan.coaches.map((c) => <View key={c.tenantId} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Avatar name={c.name} /><View style={{ flex: 1 }}><Text kind="strong">{c.name}</Text><Text kind="small" tone="mute">{t(c.isActive ? 'account.active' : 'account.paused')}</Text></View></View>) : <Text tone="mute">{t('account.none')}</Text>}
        <View style={{ height: 1, backgroundColor: colors.line }} />
        <JoinCoach another={Boolean(plan?.coaches.length)} />
        <View style={{ height: 1, backgroundColor: colors.line }} />
        {isAsking ? <>
          <Text kind="subtitle" role="heading">{t('account.logoutTitle')}</Text><Text>{t('account.logoutText')}</Text>
          {(pending.length > 0 || training) && <Note tone="err" text={t('account.lose')} />}
          <Button label={t('account.confirm')} busy={isSaving} onPress={startLogout} /><Button label={t('account.stay')} tone="soft" onPress={() => setIsAsking(false)} />
        </> : <Button label={t('account.logout')} tone="soft" onPress={() => setIsAsking(true)} />}
      </Pad>
    </Screen>
  )
}
