import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native'
import { disciplineIcon, disciplinePhoto } from '../constants/disciplines'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { usePlanFresh } from '../hooks/useStore/usePlanFresh'
import { useWorkoutText } from '../hooks/useWorkoutText'
import type { AssignmentInterface } from '../types/PlanInterface'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { TrainButton } from './TrainButton'
import { Avatar, Note, Pad, Pill, Row, Screen } from '../ui/Layout'
import { Logo, NavIcon } from '../ui/NavIcon'
import { Text } from '../ui/Text'
import { GUTTER, useTheme } from '../ui/theme'
import { isSet } from '../utils/appointments'
import { addDays, dayLetter, dayNumber, longDay, shortDay, timeOf, today, weekOf } from '../utils/dates'
import { JoinCoach } from './JoinCoach'
import { QueueNote } from './QueueNote'

export const TodayView = () => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { plan, isLoading, error, coachName, startRead } = usePlanStore()
  const { describe, statusOf } = useWorkoutText()
  usePlanFresh(startRead)
  if (!plan) return <Screen><Pad gap={16}><Logo />{error ? <><Note tone="err" text={error} /><Button label={t('retry')} tone="soft" onPress={() => startRead()} /></> : <ActivityIndicator accessibilityLabel={t('loading')} color={colors.link} />}</Pad></Screen>

  const day = today()
  const { workouts, coaches } = plan
  const next = plan.appointments?.find(isSet)
  const todays = workouts.filter((w) => w.date === day)
  const main = todays.find((w) => w.status !== 'completed') ?? todays[0]
  const others = todays.filter((w) => w !== main)
  const coming = workouts.filter((w) => w.date > day && w.status !== 'completed').slice(0, 5)
  const isPaused = coaches.length > 0 && coaches.every((c) => !c.isActive)
  const first = plan.name.trim().split(' ')[0]
  const open = (w: AssignmentInterface) => router.push({ pathname: '/rutina/[id]', params: { id: w.id } })

  return (
    <Screen bar onRefresh={() => startRead()} isLoading={isLoading}>
      <Pad gap={12}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
          <Logo />
          <Pressable role="button" aria-label={t('today.account')} onPress={() => router.push('/cuenta')} hitSlop={4}><Avatar name={plan.name || '·'} /></Pressable>
        </View>
        <Text kind="title">{first ? t('today.hello', { name: first }) : t('today.helloNoName')}</Text>
        {error !== '' && <Note text={error} />}
        <QueueNote />
        <WeekStrip start={weekOf(day, plan.units.weekStart)} day={day} workouts={workouts} />
      </Pad>

      {main && (
        <Pad>
          <View style={{ minHeight: 326, borderRadius: 28, overflow: 'hidden', backgroundColor: colors.night }}>
            <Image source={disciplinePhoto(main.discipline)} alt="" aria-hidden style={{ position: 'absolute', inset: 0 }} contentFit="cover" contentPosition={{ left: '50%', top: '30%' }} />
            <LinearGradient colors={['rgba(14,22,56,.12)', 'rgba(14,22,56,.35)', 'rgba(14,22,56,.94)']} locations={[0, 0.35, 0.8]} style={{ position: 'absolute', inset: 0 }} />
            <View style={{ flex: 1, padding: 18, justifyContent: 'flex-end' }}>
              <View style={{ marginBottom: 'auto' }}><Pill label={statusOf(main) || t('today.badge')} bg={main.status === 'completed' ? 'white' : 'now'} ink="night" /></View>
              <Text kind="title" tone="white" style={{ fontSize: 32, lineHeight: 36, marginTop: 90 }}>{main.title}</Text>
              <Text tone="white" style={{ paddingTop: 6, paddingBottom: 14 }}>{describe(main, coachName(main.tenantId))}</Text>
              <TrainButton workout={main} onOpen={() => open(main)} />
            </View>
          </View>
        </Pad>
      )}
      {!main && (
        <Pad gap={12}>
          {coaches.length === 0 ? <JoinCoach />
            : <Note title={t(isPaused ? 'today.pausedTitle' : workouts.length ? 'today.restTitle' : 'today.emptyTitle')} text={t(isPaused ? 'today.pausedText' : workouts.length ? 'today.restText' : 'today.emptyText')} />}
        </Pad>
      )}

      {next ? (
        <Pad gap={4}>
          <Pressable role="button" onPress={() => router.push({ pathname: '/cita/[id]', params: { id: next.id } })} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 24, backgroundColor: colors.note, opacity: pressed ? 0.7 : 1 })}>
            <NavIcon name="appointments" size={28} />
            <View style={{ flex: 1 }}>
              <Text kind="strong">{t('today.appointment', { name: coachName(next.tenantId).split(' ')[0], day: shortDay(today(new Date(next.startsAt))).toLowerCase(), time: timeOf(next.startsAt) })}</Text>
              <Text kind="small" tone="mute">{next.place ?? t('today.video')}, {t('today.minutes', { count: next.minutes })}</Text>
            </View>
            <Icon name="right" size={18} />
          </Pressable>
          <Button tone="text" label={t('today.appointments')} onPress={() => router.push('/citas')} />
        </Pad>
      ) : coaches.length > 0 && <Pad><Row icon="appointments" title={t('appointments.title')} text={t('appointments.noneSet')} onPress={() => router.push('/citas')} /></Pad>}
      {others.length > 0 && <Pad>{others.map((w) => <Row key={w.id} icon={disciplineIcon(w.discipline)} title={t('today.also', { title: w.title })} text={describe(w, coachName(w.tenantId))} badge={statusOf(w)} onPress={() => open(w)} />)}</Pad>}

      {coming.length > 0 && (
        <View style={{ gap: 10 }}>
          <Pad><Text kind="subtitle" role="heading">{t('today.next')}</Text></Pad>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: GUTTER }}>
            {coming.map((w, i) => (
              <Pressable key={w.id} role="button" aria-label={`${longDay(w.date)}, ${w.title}, ${describe(w, coachName(w.tenantId))}`} onPress={() => open(w)}
                style={({ pressed }) => ({ width: 210, minHeight: 170, padding: 18, borderRadius: 24, backgroundColor: pressed ? colors.nightDown : colors.night, borderWidth: 1, borderColor: colors.line })}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 'auto', paddingBottom: 16 }}><Avatar name={coachName(w.tenantId)} size={28} now={i === 0} /><Text kind="label" tone="white" numberOfLines={1} style={{ flex: 1 }}>{coachName(w.tenantId)}</Text></View>
                <Text kind="label" tone="now">{shortDay(w.date)}</Text>
                <Text kind="wide" tone="white" numberOfLines={3} style={{ fontSize: 18, lineHeight: 22 }}>{w.title}</Text>
                <Text kind="small" tone="white">{describe(w)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
    </Screen>
  )
}

const WeekStrip = ({ start, day, workouts }: { start: string; day: string; workouts: AssignmentInterface[] }) => {
  const { t } = useTranslation()
  const { colors, isDark } = useTheme()
  return (
    <View role="list" aria-label={t('today.week')} style={{ flexDirection: 'row', gap: 2 }}>
      {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d) => {
        const its = workouts.filter((w) => w.date === d)
        const isToday = d === day
        const dot = !its.length ? 'transparent' : isToday ? colors.now : its.every((w) => w.status === 'completed') ? colors.okInk : colors.link
        return (
          <View key={d} accessible role="listitem" aria-label={[longDay(d), ...its.map((w) => w.title)].join(', ')} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 8, borderRadius: 18, backgroundColor: isToday ? (isDark ? colors.surface : colors.night) : 'transparent' }}>
            <Text kind="small" maxFontSizeMultiplier={1.3} tone={isToday ? 'white' : 'mute'} style={{ lineHeight: 18 }}>{dayLetter(d)}</Text>
            <Text kind="strong" maxFontSizeMultiplier={1.3} tone={isToday ? 'white' : 'ink'} style={{ fontSize: 17, lineHeight: 22 }}>{dayNumber(d)}</Text>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} />
          </View>
        )
      })}
    </View>
  )
}
