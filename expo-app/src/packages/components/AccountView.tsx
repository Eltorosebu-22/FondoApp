import { router, type Href } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useQueueStore } from '../hooks/useStore/useQueueStore'
import { useSessionStore } from '../hooks/useStore/useSessionStore'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import { Button, RoundButton } from '../ui/Button'
import { Avatar, Note, Pad, Row, Screen } from '../ui/Layout'
import type { NavIconName } from '../ui/NavIcon'
import { Text } from '../ui/Text'
import { goBack } from '../utils/navigation'

export const AccountView = () => {
  const { t } = useTranslation()
  const { user, isSaving, startLogout } = useSessionStore()
  const { plan } = usePlanStore()
  const { pending } = useQueueStore()
  const { training, mode } = useTrainingStore()
  const [isAsking, setIsAsking] = useState(false)
  const rows: { icon: NavIconName; title: string; text: string; to: Href }[] = [
    { icon: 'athletes', title: t('account.data'), text: t('account.dataText'), to: '/cuenta/datos' },
    { icon: 'chat', title: t('account.phone'), text: plan?.whatsapp || t('account.phoneText'), to: '/cuenta/whatsapp' },
    { icon: 'profile', title: t('account.coaches'), text: plan?.coaches.map((c) => c.name).join(', ') || t('account.none'), to: '/cuenta/coaches' },
    { icon: 'appointments', title: t('account.appointments'), text: t('account.appointmentsText'), to: '/citas' },
    { icon: 'workouts', title: t('account.training'), text: t(`train.modes.${mode}`), to: '/cuenta/entrenar' },
    { icon: 'strength', title: t('account.units'), text: t('account.unitsText', { weight: plan?.units.weight ?? 'kg', distance: plan?.units.distance ?? 'km' }), to: '/cuenta/unidades' },
    { icon: 'settings', title: t('account.privacy'), text: t('account.privacyText'), to: '/cuenta/privacidad' },
  ]
  return (
    <Screen>
      <Pad gap={16}>
        <View style={{ marginLeft: -12 }}><RoundButton icon="left" label={t('back')} onPress={goBack} /></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}><Avatar name={plan?.name || '·'} size={72} /><View style={{ flex: 1 }}><Text kind="wide" role="heading">{plan?.name || t('account.title')}</Text><Text kind="small" tone="mute">{user?.email}</Text></View></View>
        <View>{rows.map((r) => <Row key={r.title} icon={r.icon} title={r.title} text={r.text} onPress={() => router.push(r.to)} />)}</View>
        {isAsking ? <>
          <Text kind="subtitle" role="heading">{t('account.logoutTitle')}</Text><Text>{t('account.logoutText')}</Text>
          {(pending.length > 0 || training) && <Note tone="err" text={t('account.lose')} />}
          <Button label={t('account.confirm')} busy={isSaving} onPress={startLogout} /><Button label={t('account.stay')} tone="soft" onPress={() => setIsAsking(false)} />
        </> : <Button label={t('account.logout')} tone="text" onPress={() => setIsAsking(true)} />}
      </Pad>
    </Screen>
  )
}
