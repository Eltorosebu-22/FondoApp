import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { disciplineIcon } from '../constants/disciplines'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useWorkoutText } from '../hooks/useWorkoutText'
import type { AssignmentInterface } from '../types/PlanInterface'
import { Button } from '../ui/Button'
import { Note, Pad, Row, Screen } from '../ui/Layout'
import { Chips } from '../ui/Segmented'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { addDays, shortDay, today, weekOf } from '../utils/dates'
import { allItems } from '../utils/workout'

export const WorkoutsView = () => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { plan, isLoading, error, coachName, startRead } = usePlanStore()
  const { describe, statusOf } = useWorkoutText()
  const [coach, setCoach] = useState('all')
  const day = today()
  const workouts = (plan?.workouts ?? []).filter((w) => coach === 'all' || w.tenantId === coach)
  const weekEnd = addDays(weekOf(day, plan?.units.weekStart ?? 'monday'), 6)
  const main = workouts.find((w) => w.date === day && w.status !== 'completed')
  const groups = [
    { title: t('tabs.today'), list: workouts.filter((w) => w.date === day && w !== main) },
    { title: t('workouts.week'), list: workouts.filter((w) => w.date > day && w.date <= weekEnd) },
    { title: t('workouts.later'), list: workouts.filter((w) => w.date > weekEnd) },
    { title: t('workouts.past'), list: workouts.filter((w) => w.date < day).reverse() },
  ].filter((g) => g.list.length)
  const active = plan?.coaches.filter((c) => c.isActive) ?? []
  const open = (w: AssignmentInterface) => router.push({ pathname: '/rutina/[id]', params: { id: w.id } })

  return (
    <Screen bar onRefresh={() => startRead()} isLoading={isLoading}>
      <Pad gap={12}><Text kind="title">{t('workouts.title')}</Text>{error !== '' && <Note text={error} />}</Pad>
      {active.length > 1 && <Chips label={t('workouts.filter')} value={coach} onChange={setCoach} options={[{ value: 'all', label: t('workouts.all') }, ...active.map((c) => ({ value: c.tenantId, label: c.name }))]} />}
      {main && (
        <Pad>
          <View style={{ borderRadius: 28, padding: 20, gap: 12, backgroundColor: colors.primary }}>
            <Text kind="label" tone="now">{t('tabs.today')}</Text>
            <View><Text kind="wide" tone="white">{main.title}</Text><Text tone="white">{describe(main, coachName(main.tenantId))}</Text></View>
            <Text tone="white">{t('exercises', { count: allItems(main.content).length })}</Text>
            <Button label={t('today.open')} tone="now" onPress={() => open(main)} />
          </View>
        </Pad>
      )}
      {groups.map((g) => (
        <Pad key={g.title}>
          <Text kind="subtitle" role="heading">{g.title}</Text>
          {g.list.map((w) => <Row key={w.id} icon={disciplineIcon(w.discipline)} title={w.title} text={[w.date !== day && shortDay(w.date), describe(w, active.length > 1 ? coachName(w.tenantId) : '')].filter(Boolean).join(', ')} badge={statusOf(w)} onPress={() => open(w)} />)}
        </Pad>
      ))}
      {!main && !groups.length && <Pad><Text tone="mute">{t('workouts.none')}</Text></Pad>}
    </Screen>
  )
}
