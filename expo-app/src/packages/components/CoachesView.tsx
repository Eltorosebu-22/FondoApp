import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useAccountStore } from '../hooks/useStore/useAccountStore'
import { useAppointmentsStore } from '../hooks/useStore/useAppointmentsStore'
import { useCoachChat, useReplyHours } from '../hooks/useStore/useCoachChat'
import { usePlanFresh } from '../hooks/useStore/usePlanFresh'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import type { CoachInterface } from '../types/PlanInterface'
import { Button } from '../ui/Button'
import { Avatar, Note, Page } from '../ui/Layout'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { JoinCoach } from './JoinCoach'
import { PhoneForm } from './PhoneForm'

const CoachCard = ({ coach, canBook }: { coach: CoachInterface; canBook: boolean }) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const chat = useCoachChat()
  const hours = useReplyHours(coach.tenantId)
  const { isSaving, error, startLeave } = useAccountStore()
  const [isAsking, setIsAsking] = useState(false)
  const name = coach.name.split(' ')[0]
  return (
    <View style={{ gap: 12, padding: 18, borderRadius: 28, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar name={coach.name} size={52} />
        <View style={{ flex: 1 }}><Text kind="strong" role="heading">{coach.name}</Text><Text kind="small" tone="mute">{t(coach.isActive ? 'account.active' : 'account.paused')}</Text></View>
      </View>
      {coach.isActive && <Button label={t('coaches.write')} busy={chat.isOpening} onPress={() => chat.startChat(coach.tenantId, name, t('coaches.message', { name }))} />}
      {canBook && <Button tone="text" label={t('coaches.book')} onPress={() => router.push('/reservar')} />}
      {hours !== '' && <Text kind="small" tone="mute">{t('coaches.hours', { hours })}</Text>}
      {(chat.error || error) !== '' && <Note tone="err" text={chat.error || error} />}
      {isAsking ? <>
        <Text kind="strong" role="heading">{t('coaches.leaveTitle', { name })}</Text><Text>{t('coaches.leaveText')}</Text>
        <Button label={t('coaches.leaveNo')} onPress={() => setIsAsking(false)} /><Button tone="text" label={t('coaches.leaveYes')} busy={isSaving} onPress={() => startLeave(coach.tenantId)} />
      </> : <Button tone="text" label={t('coaches.leave', { name })} onPress={() => setIsAsking(true)} />}
    </View>
  )
}

export const CoachesView = () => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { plan } = usePlanStore()
  const { booking, startRead } = useAppointmentsStore()
  usePlanFresh(startRead)
  const coaches = plan?.coaches ?? []
  return (
    <Page title={t('account.coaches')} text={t(coaches.length ? 'account.coachesText' : 'account.none')}>
      {coaches.map((c) => <CoachCard key={c.tenantId} coach={c} canBook={Boolean(booking?.access.some((a) => a.tenantId === c.tenantId && a.canBook))} />)}
      <PhoneForm />
      <View style={{ height: 1, backgroundColor: colors.line }} />
      <JoinCoach another={coaches.length > 0} />
    </Page>
  )
}
