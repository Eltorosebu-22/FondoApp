import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native'
import { useAppointmentsStore } from '../hooks/useStore/useAppointmentsStore'
import { usePlanFresh } from '../hooks/useStore/usePlanFresh'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useSlots } from '../hooks/useStore/useSlots'
import type { AppointmentInterface, AppointmentTypeInterface } from '../types/AppointmentInterface'
import { Button, RoundButton } from '../ui/Button'
import { Note, Pad, Pill, Screen } from '../ui/Layout'
import { NavIcon } from '../ui/NavIcon'
import { Text } from '../ui/Text'
import { GUTTER, useTheme } from '../ui/theme'
import { dayNumber, longDay, monthName, monthShort, shortDay, timeOf, today, weekdayName } from '../utils/dates'
import { goBack } from '../utils/navigation'
import { newId } from '../utils/training'

const dayOf = (instant: string) => today(new Date(instant))

// `moving`: la cita suya para la que pide otra hora. Sin ella, reserva una nueva.
export const BookView = ({ moving }: { moving?: string }) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { coachName } = usePlanStore()
  const { appointments, booking, isLoading, error, startRead } = useAppointmentsStore()
  const [picked, setPicked] = useState<{ tenantId?: string; typeId?: string }>({})
  usePlanFresh(startRead)
  const back = <View style={{ marginLeft: -12 }}><RoundButton icon="left" label={t('back')} onPress={goBack} /></View>
  const item = appointments.find((a) => a.id === moving)
  const open = booking?.access.filter((a) => (moving ? a.canMove && a.tenantId === item?.tenantId : a.canBook)) ?? []
  const tenantId = open.find((a) => a.tenantId === picked.tenantId)?.tenantId ?? open[0]?.tenantId
  const types = booking?.types.filter((x) => x.tenantId === tenantId && (!moving || x.id === item?.typeId)) ?? []
  const type = types.find((x) => x.id === picked.typeId) ?? types[0]
  if (!booking || !type) return (
    <Screen><Pad gap={16}>{back}<Text kind="title">{t(moving ? 'book.moveTitle' : 'book.title')}</Text>
      {!booking && !error ? <ActivityIndicator accessibilityLabel={t('loading')} color={colors.link} /> : <Text>{!booking ? error : t(open.length && !moving ? 'book.noTypes' : 'book.notAllowed')}</Text>}
    </Pad></Screen>
  )
  const card = (isOn: boolean) => ({ flexGrow: 1, flexBasis: 150, minHeight: 60, justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 24, backgroundColor: isOn ? colors.primary : colors.surface } as const)
  return (
    <Screen onRefresh={startRead} isLoading={isLoading}>
      <Pad gap={16}>
        {back}
        <View><Text kind="title">{t(moving ? 'book.moveTitle' : 'book.title')}</Text><Text tone="mute">{item ? t('book.now', { when: `${longDay(dayOf(item.startsAt)).toLowerCase()}, ${timeOf(item.startsAt)}` }) : t('book.subtitle', { name: coachName(type.tenantId).split(' ')[0] })}</Text></View>
        {open.length > 1 && <View role="radiogroup" aria-label={t('appointment.coach')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{open.map((a) => <Pressable key={a.tenantId} role="radio" aria-checked={a.tenantId === tenantId} onPress={() => setPicked({ tenantId: a.tenantId })} style={card(a.tenantId === tenantId)}><Text kind="strong" tone={a.tenantId === tenantId ? 'white' : 'ink'}>{coachName(a.tenantId)}</Text></Pressable>)}</View>}
        {!moving && <View role="radiogroup" aria-label={t('book.type')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{types.map((x) => {
          const isOn = x.id === type.id
          return <Pressable key={x.id} role="radio" aria-checked={isOn} onPress={() => setPicked({ tenantId, typeId: x.id })} style={card(isOn)}><Text kind="strong" tone={isOn ? 'white' : 'ink'}>{x.name}</Text><Text kind="small" tone={isOn ? 'white' : 'ink'}>{t('today.minutes', { count: x.minutes })}, {t(`appointments.kinds.${x.kind}`)}</Text></Pressable>
        })}</View>}
      </Pad>
      <SlotPicker key={type.id} type={type} item={item} coach={coachName(type.tenantId).split(' ')[0]} />
    </Screen>
  )
}

const SlotPicker = ({ type, item, coach }: { type: AppointmentTypeInterface; item?: AppointmentInterface; coach: string }) => {
  const { t } = useTranslation()
  const { colors, isDark } = useTheme()
  const { slots, until, left, isLoading, error, hasMore, startFirst, startMore, startLeft } = useSlots(type.id, item?.id)
  const { isSaving, saveError, startBook, startMove } = useAppointmentsStore()
  const [pickedDay, setPickedDay] = useState('')
  // El id se queda con la hora elegida: si se repite el envío por mala señal, no se reserva dos veces.
  const [picked, setChoice] = useState<{ id: string; startsAt: string } | null>(null)
  const free = slots.filter((s) => Date.parse(s.startsAt) !== Date.parse(item?.startsAt ?? ''))
  const choice = free.some((s) => s.startsAt === picked?.startsAt) ? picked : null
  const days = [...new Set(free.map((s) => dayOf(s.startsAt)))]
  const day = days.includes(pickedDay) ? pickedDay : days[0]
  const places = [...new Set(free.filter((s) => dayOf(s.startsAt) === day).map((s) => s.place))]
  const count = left?.day === (day ?? today()) ? left.count : null
  const save = async () => {
    if (!choice) return
    const isDone = item ? await startMove(item.id, choice.startsAt) : await startBook(choice.id, type.id, choice.startsAt)
    if (isDone) return item ? goBack() : router.replace({ pathname: '/cita/[id]', params: { id: choice.id } })
    // Pudo ganarle la hora otra persona: se ven las que quedan.
    startFirst()
  }
  return (
    <>
      {saveError !== '' && <Pad><Note tone="err" text={saveError} /></Pad>}
      {error !== '' && !saveError && <Pad gap={12}><Note tone="err" text={error} /><Button tone="soft" label={t('retry')} onPress={slots.length ? startMore : startFirst} /></Pad>}
      {day && <>
        <Pad gap={8}>
          {count !== null && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}><Pill label={t('book.left', { count })} bg="ok" ink="okInk" /><Text kind="small" tone="mute">{t(`book.period.${type.period}`)}</Text></View>}
          <Text kind="subtitle" role="heading">{monthName(day)}</Text>
        </Pad>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} role="radiogroup" aria-label={t('book.day')} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6, paddingHorizontal: GUTTER }}>
          {days.map((d) => {
            const isOn = d === day
            const ink = isOn ? 'white' : 'ink'
            return (
              <Pressable key={d} role="radio" aria-checked={isOn} aria-label={longDay(d)} onPress={() => { setPickedDay(d); setChoice(null); startLeft(d) }} style={{ minWidth: 54, minHeight: 76, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: isOn ? (isDark ? colors.primary : colors.night) : colors.soft }}>
                <Text kind="small" maxFontSizeMultiplier={1.3} tone={ink} style={{ lineHeight: 18 }}>{weekdayName(d)}</Text><Text kind="strong" maxFontSizeMultiplier={1.3} tone={ink} style={{ fontSize: 20 }}>{dayNumber(d)}</Text><Text kind="small" maxFontSizeMultiplier={1.3} tone={ink} style={{ lineHeight: 16 }}>{monthShort(d)}</Text>
              </Pressable>
            )
          })}
        </ScrollView>
        <Pad gap={12}>
          {places.map((place) => (
            <View key={place ?? ''} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><NavIcon name={place ? 'place' : 'video'} size={20} /><Text kind="strong" style={{ flex: 1 }}>{place ?? t('today.video')}</Text></View>
              <View role="radiogroup" aria-label={place ?? t('today.video')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {free.filter((s) => dayOf(s.startsAt) === day && s.place === place).map((s) => {
                  const isOn = choice?.startsAt === s.startsAt
                  return <Pressable key={s.startsAt} role="radio" aria-checked={isOn} onPress={() => { if (!isOn) setChoice({ id: newId(), startsAt: s.startsAt }) }} style={{ minWidth: 78, minHeight: 48, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: isOn ? colors.primary : colors.surface }}><Text kind="strong" tone={isOn ? 'white' : 'ink'}>{timeOf(s.startsAt)}</Text></Pressable>
                })}
              </View>
            </View>
          ))}
        </Pad>
      </>}
      <Pad gap={12}>
        {isLoading && <ActivityIndicator accessibilityLabel={t('loading')} color={colors.link} />}
        {!isLoading && !error && !day && <Text>{count === 0 ? t('book.full', { name: coach }) : t('book.none', { day: shortDay(until).toLowerCase() })}</Text>}
        {!isLoading && !error && hasMore && <Button tone="text" label={t('book.more')} onPress={startMore} />}
        {day && item && <Text tone="mute">{t('book.moveNote', { name: coach })}</Text>}
        {day && <Button label={choice ? t(item ? 'book.ask' : 'book.save', { when: `${shortDay(dayOf(choice.startsAt)).toLowerCase()}, ${timeOf(choice.startsAt)}` }) : t('book.pick')} disabled={!choice} busy={isSaving} onPress={save} />}
      </Pad>
    </>
  )
}
