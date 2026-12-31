import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { disciplineIcon } from '../constants/disciplines'
import { TrainButton } from './TrainButton'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useWorkoutText } from '../hooks/useWorkoutText'
import { RoundButton } from '../ui/Button'
import { Muscles } from '../ui/BodyMap'
import { Avatar, Pad, Pill, Screen } from '../ui/Layout'
import { NavIcon } from '../ui/NavIcon'
import { Segmented } from '../ui/Segmented'
import { Text } from '../ui/Text'
import { GUTTER, useTheme } from '../ui/theme'
import { longDay, today } from '../utils/dates'
import { goBack } from '../utils/navigation'
import { allItems, amountText, blockText, loadText, maxOf, musclesOf } from '../utils/workout'

export const WorkoutView = ({ id }: { id: string }) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { top } = useSafeAreaInsets()
  const { plan, coachName } = usePlanStore()
  const { typeOf } = useWorkoutText()
  const [tab, setTab] = useState<'exercises' | 'muscles' | 'note'>('exercises')
  const workout = plan?.workouts.find((w) => w.id === id)
  if (!plan || !workout) return <Screen><Pad gap={12}><RoundButton icon="left" label={t('back')} onPress={goBack} /><Text kind="title">{t('workout.missingTitle')}</Text><Text>{t('workout.missingText')}</Text></Pad></Screen>

  const { content, exercises } = workout
  const coach = coachName(workout.tenantId)
  const items = allItems(content)
  const type = typeOf(workout)
  return (
    <Screen top={false}>
      <View style={{ paddingTop: top + 8, paddingHorizontal: GUTTER, paddingBottom: 24, gap: 10, backgroundColor: colors.primary }}>
        <RoundButton icon="left" label={t('back')} onPress={goBack} />
        <Text kind="title" tone="white" style={{ paddingTop: 6 }}>{workout.title}</Text>
        <Text tone="white">{workout.date === today() ? t('workout.today', { name: coach }) : `${longDay(workout.date)}, ${t('today.with', { name: coach })}`}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {type !== '' && <Pill label={type} icon={disciplineIcon(workout.discipline)} bg="white" ink="night" />}
          {workout.minutes !== null && <Pill label={t('today.minutes', { count: workout.minutes })} bg="white" ink="night" />}
          <Pill label={t('workout.blocks', { count: content.blocks.length })} bg="white" ink="night" />
        </View>
      </View>
      <Pad gap={18}>
        <Segmented label={t('workout.tabs')} value={tab} onChange={setTab} options={(['exercises', 'muscles', 'note'] as const).map((value) => ({ value, label: t(`workout.${value}`) }))} />
        {tab === 'exercises' && content.blocks.map((block) => (
          <View key={block.key}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 }}>
              <Text kind="subtitle" role="heading">{block.name}</Text>
              <Text kind="small" tone="mute">{blockText(block)}</Text>
            </View>
            {block.notes && <Text tone="mute">{block.notes}</Text>}
            {block.items.map((item) => {
              const exercise = exercises.find((e) => e.id === item.exercise_id)
              const name = exercise?.name ?? t(item.type === 'transition' ? 'workout.transition' : 'workout.noName')
              const what = [amountText(item, plan.units), !item.set_list && loadText(item.load, plan.units, maxOf(plan.maxes, item.exercise_id))].filter(Boolean).join(', ')
              const hasNote = plan.notes.some((n) => n.exerciseId === item.exercise_id && n.tenantId === workout.tenantId)
              return (
                <Pressable key={item.key} role="button" aria-label={[name, what, hasNote && t('workout.hasNote')].filter(Boolean).join(', ')} onPress={() => router.push({ pathname: '/rutina/[id]/[item]', params: { id, item: item.key } })}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line, opacity: pressed ? 0.6 : 1 })}>
                  <View style={{ minWidth: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}><Text kind="strong" maxFontSizeMultiplier={1.2} tone="link">{items.indexOf(item) + 1}</Text></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text kind="strong">{name}</Text>
                    {hasNote && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><NavIcon name="chat" size={14} /><Text kind="small" tone="mute">{t('workout.hasNote')}</Text></View>}
                  </View>
                  <Text kind="strong" style={{ maxWidth: '48%', textAlign: 'right' }}>{what}</Text>
                </Pressable>
              )
            })}
          </View>
        ))}
        {tab === 'muscles' && <Muscles list={musclesOf(items, exercises)} />}
        {tab === 'note' && (workout.notes ? (
          <View style={{ flexDirection: 'row', gap: 12 }}><Avatar name={coach} /><View style={{ flex: 1 }}><Text kind="strong">{coach}</Text><Text>{workout.notes}</Text></View></View>
        ) : <Text tone="mute">{t('workout.noNote')}</Text>)}
        <TrainButton workout={workout} />
      </Pad>
    </Screen>
  )
}
