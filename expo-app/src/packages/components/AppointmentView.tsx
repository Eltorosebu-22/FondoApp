import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, Linking, Pressable, View } from 'react-native'
import { useAppointmentsStore } from '../hooks/useStore/useAppointmentsStore'
import { useCoachChat } from '../hooks/useStore/useCoachChat'
import { usePlanFresh } from '../hooks/useStore/usePlanFresh'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useAddToCalendar } from '../hooks/useAddToCalendar'
import { usePlace } from '../hooks/usePlace'
import { Button, RoundButton } from '../ui/Button'
import { Avatar, Note, Pad, Pill, Screen } from '../ui/Layout'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { hasStarted, isLate, isLive, isSet, moveOf, statusOf } from '../utils/appointments'
import { longDay, timeOf, today } from '../utils/dates'
import { goBack } from '../utils/navigation'

const dayOf = (instant: string) => today(new Date(instant))

export const AppointmentView = ({ id }: { id: string }) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { plan, coachName } = usePlanStore()
  const { appointments, booking, isLoading, isSaving, error, saveError, startRead, startConfirm, startCancel, startMove } = useAppointmentsStore()
  const chat = useCoachChat()
  const { canAdd, state, startAdd } = useAddToCalendar()
  const [isAsking, setIsAsking] = useState(false)
  const [cancelled, setCancelled] = useState('')
  usePlanFresh(startRead)
  const item = [...appointments, ...(booking?.past ?? [])].find((a) => a.id === id)
  const canOpen = item !== undefined && isSet(item)
  const place = usePlace(id, canOpen)
  const back = <View style={{ marginLeft: -12 }}><RoundButton icon="left" label={t('back')} onPress={goBack} /></View>
  const canBook = booking?.access.some((a) => a.canBook)

  if (cancelled) return <Screen><Pad gap={16}>{back}<Text kind="title">{t('appointment.cancelled')}</Text><View role="status"><Text>{t('appointment.told', { name: cancelled })}</Text></View>{canBook && <Button tone="soft" label={t('book.other')} onPress={() => router.replace('/reservar')} />}</Pad></Screen>
  if (!item) return <Screen onRefresh={startRead} isLoading={isLoading}><Pad gap={16}>{back}{isLoading || (!booking && !error) ? <ActivityIndicator accessibilityLabel={t('loading')} color={colors.link} /> : <><Text kind="title">{t('appointment.missing')}</Text><Text>{error || t('appointment.missingText')}</Text></>}</Pad></Screen>

  const coach = coachName(item.tenantId)
  const name = coach.split(' ')[0] || t('appointment.yourCoach')
  const day = dayOf(item.startsAt)
  const status = statusOf(item)
  const move = moveOf(item)
  const canChange = isLive(item) && !hasStarted(item)
  const type = booking?.types.find((x) => x.id === item.typeId && x.tenantId === item.tenantId)
  const access = booking?.access.find((a) => a.tenantId === item.tenantId)
  const isLateNow = isLate(item, type)
  const mayMove = canChange && item.isMine && access?.canMove === true && type !== undefined
  const canWrite = plan?.coaches.some((c) => c.tenantId === item.tenantId && c.isActive)
  const workout = plan?.workouts.find((w) => w.date === day && w.tenantId === item.tenantId)
  const line = { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.line } as const
  const say = (instant: string) => `${longDay(dayOf(instant)).toLowerCase()}, ${timeOf(instant)}`
  return (
    <Screen onRefresh={startRead} isLoading={isLoading}>
      <Pad gap={16}>
        {back}
        <View><Text kind="title">{t('appointment.title')}</Text><Text tone="mute">{longDay(day)}</Text></View>
        {error !== '' && <Note text={error} />}
        <View style={{ borderRadius: 28, paddingHorizontal: 22, paddingVertical: 20, gap: 6, backgroundColor: canChange ? colors.primary : colors.night, borderWidth: 1, borderColor: canChange ? colors.primary : colors.line }}>
          <Text kind="title" role="none" tone="white" style={{ fontSize: 48, lineHeight: 54 }}>{timeOf(item.startsAt)}</Text>
          <Text tone="white">{item.title}, {t('today.minutes', { count: item.minutes })}, {t(`appointments.kinds.${item.kind}`)}</Text>
          {status === 'confirmed' && canChange && <Pill label={t('appointments.status.confirmed')} bg="ok" ink="okInk" />}
        </View>
        {move && <Note title={t('appointment.moveTitle', { when: say(move.startsAt) })} text={t('appointment.moveText', { name, when: say(item.startsAt) })} />}
        {status === 'requested' && item.expiresAt && canChange && <Note title={t('appointment.requestTitle', { name })} text={t('appointment.requestText', { when: say(item.expiresAt) })} />}
        {['declined', 'expired', 'cancelled'].includes(status) && <Note tone="err" text={t(`appointment.off.${status}`, { name })} />}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Avatar name={coach || '·'} /><View style={{ flex: 1 }}><Text kind="strong">{coach || t('appointment.oldCoach')}</Text><Text kind="small" tone="mute">{t('appointment.coach')}</Text></View>
        </View>
        {canWrite && <Button tone="soft" label={t('appointment.write', { name })} busy={chat.isOpening} onPress={() => chat.startChat(item.tenantId, name, t('appointment.message', { name, when: say(item.startsAt) }))} />}
        {chat.error !== '' && <Note text={chat.error} />}

        <View>
          {item.kind === 'in_person' && <View style={line}><Text>{t('appointment.place')}</Text><View style={{ flex: 1 }}><Text kind="strong" style={{ textAlign: 'right' }}>{item.place}</Text>{place?.address && <Text kind="small" tone="mute" style={{ textAlign: 'right' }}>{place.address}</Text>}{place?.directions && <Text kind="small" tone="mute" style={{ textAlign: 'right' }}>{place.directions}</Text>}</View></View>}
          {workout && <Pressable role="link" onPress={() => router.push({ pathname: '/rutina/[id]', params: { id: workout.id } })} style={line}><Text>{t('appointment.workout')}</Text><Text kind="strong" tone="link" style={{ flex: 1, textAlign: 'right' }}>{workout.title}</Text></Pressable>}
        </View>
        {place?.address && <Button tone="soft" label={t('appointment.map')} onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.address!)}`)} />}
        {canOpen && item.kind === 'video' && (place?.videoUrl ? <Button tone="soft" label={t('appointment.join')} onPress={() => Linking.openURL(place.videoUrl!)} /> : place && <Text tone="mute">{t('appointment.noLink', { name })}</Text>)}

        {canAdd && canOpen && canChange && <Button tone="soft" label={t('appointment.calendar')} onPress={() => startAdd(item, t('appointments.with', { title: item.title, name }), [item.place, place?.address].filter(Boolean).join(', ') || t('today.video'))} />}
        {state !== 'idle' && <View role="status"><Note text={t(state === 'added' ? 'appointment.calendarNote' : 'appointment.calendarFailed', { name })} /></View>}
        {saveError !== '' && <Note tone="err" text={saveError} />}
        {canChange && (isAsking ? <>
          <Text kind="subtitle" role="heading">{t('appointment.askTitle')}</Text>
          <Text>{t('appointment.askText', { name })}{isLateNow && type?.max ? ` ${t('appointment.lateText')}` : ''}</Text>
          <Button label={t('appointment.askYes')} busy={isSaving} onPress={async () => { if (await startCancel(id)) setCancelled(name) }} /><Button tone="soft" label={t('appointment.askNo')} disabled={isSaving} onPress={() => setIsAsking(false)} />
        </> : <>
          {status === 'scheduled' && !move && <Button label={t('appointment.going')} busy={isSaving} onPress={() => startConfirm(id)} />}
          {move && <Button tone="soft" label={t('appointment.undoMove')} busy={isSaving} onPress={() => startMove(id, item.startsAt)} />}
          {mayMove && !isLateNow && <Button tone="soft" label={t('appointment.other')} disabled={isSaving} onPress={() => router.push({ pathname: '/reservar', params: { mover: id } })} />}
          {mayMove && isLateNow && <Text tone="mute">{t('appointment.lateMove')}</Text>}
          <Button tone="text" label={t('appointment.cannot')} disabled={isSaving} onPress={() => setIsAsking(true)} />
        </>)}
      </Pad>
    </Screen>
  )
}
