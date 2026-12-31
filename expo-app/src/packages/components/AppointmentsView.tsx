import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useAppointmentsStore } from '../hooks/useStore/useAppointmentsStore'
import { usePlanFresh } from '../hooks/useStore/usePlanFresh'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { Button, RoundButton } from '../ui/Button'
import { Note, Pad, Screen } from '../ui/Layout'
import { Text } from '../ui/Text'
import { hasStarted, isLive } from '../utils/appointments'
import { goBack } from '../utils/navigation'
import { AppointmentRow } from './AppointmentRow'

export const AppointmentsView = () => {
  const { t } = useTranslation()
  const { coachName } = usePlanStore()
  const { appointments, booking, isLoading, error, startRead } = useAppointmentsStore()
  usePlanFresh(startRead)
  const groups = [
    { title: t('appointments.next'), list: appointments.filter(isLive) },
    { title: t('appointments.failed'), list: appointments.filter((a) => !isLive(a) && !hasStarted(a)) },
    { title: t('appointments.past'), list: booking?.past ?? [] },
  ]
  const canBook = booking?.access.some((a) => a.canBook)
  return (
    <Screen onRefresh={startRead} isLoading={isLoading}>
      <Pad gap={16}>
        <View style={{ marginLeft: -12 }}><RoundButton icon="left" label={t('back')} onPress={goBack} /></View>
        <View><Text kind="title">{t('appointments.title')}</Text><Text tone="mute">{t(canBook ? 'appointments.canBook' : 'appointments.coachBooks')}</Text></View>
        {error !== '' && <Note text={error} />}
        {canBook && <Button label={t('book.title')} onPress={() => router.push('/reservar')} />}
        {groups.map((g, i) => (g.list.length > 0 || i === 0) && (
          <View key={g.title} style={{ gap: 8 }}>
            <Text kind="subtitle" role="heading">{g.title}</Text>
            <View>{g.list.map((a) => <AppointmentRow key={a.id} item={a} coach={coachName(a.tenantId).split(' ')[0]} onPress={() => router.push({ pathname: '/cita/[id]', params: { id: a.id } })} />)}</View>
            {!g.list.length && <Text tone="mute">{t(booking || !isLoading ? 'appointments.none' : 'loading')}</Text>}
          </View>
        ))}
      </Pad>
    </Screen>
  )
}
