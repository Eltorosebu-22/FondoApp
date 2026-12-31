import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Linking, View } from 'react-native'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useCoachChat } from '../hooks/useStore/useCoachChat'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import { Muscles } from '../ui/BodyMap'
import { Button, RoundButton } from '../ui/Button'
import { Note, Pad, Screen } from '../ui/Layout'
import { Segmented } from '../ui/Segmented'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { goBack } from '../utils/navigation'
import { chosen } from '../utils/training'
import { isVideoUrl } from '../utils/video'
import { allItems, amountText, howLines, loadText, maxOf, paceText, restText, setLines, tempoText } from '../utils/workout'

export const ExerciseView = ({ id, itemKey }: { id: string; itemKey: string }) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { plan, coachName } = usePlanStore()
  const [tab, setTab] = useState<'technique' | 'muscles'>('technique')
  const { training } = useTrainingStore()
  const { isOpening, error, startChat } = useCoachChat()
  const workout = training?.workout.id === id ? training.workout : plan?.workouts.find((w) => w.id === id)
  const found = workout && allItems(workout.content).find((i) => i.key === itemKey)
  const item = found && (training?.workout.id === id ? chosen(found, training.swapped) : found)
  if (!plan || !workout || !item) return <Screen><Pad gap={12}><RoundButton icon="left" label={t('back')} onPress={goBack} /><Text kind="title">{t('workout.missingTitle')}</Text><Text>{t('workout.missingText')}</Text></Pad></Screen>

  const nameOf = (exerciseId?: string) => workout.exercises.find((e) => e.id === exerciseId)?.name
  const exercise = workout.exercises.find((e) => e.id === item.exercise_id)
  const max = maxOf(plan.maxes, item.exercise_id)
  const amount = amountText(item, plan.units)
  const stats = [
    { label: t(item.sets !== undefined || item.set_list ? 'exercise.sets' : 'exercise.amount'), value: amount },
    { label: t('exercise.load'), value: item.set_list ? '' : loadText(item.load, plan.units, max) },
    { label: t('exercise.pace'), value: paceText(item) },
    { label: t('exercise.rest'), value: restText(item) },
  ].filter((s) => s.value)
  const video = [item.video_url, exercise?.video_url].find((url) => url && isVideoUrl(url))
  const note = plan.notes.find((n) => n.exerciseId === item.exercise_id && n.tenantId === workout.tenantId)
  const coach = coachName(workout.tenantId).split(' ')[0]
  const canSend = exercise !== undefined && plan.coaches.some((c) => c.tenantId === workout.tenantId && c.isActive)
  const tempo = item.tempo ? tempoText(item.tempo) : ''
  const how = [tempo, ...howLines(item), item.notes, nameOf(item.alternative_exercise_id) && t('exercise.alternative', { name: nameOf(item.alternative_exercise_id) })].filter(Boolean).join('\n')
  const steps = (exercise?.technique_notes ?? '').split('\n').map((line) => line.trim()).filter(Boolean)
  const lines = setLines(item, plan.units, max)
  const zones = (role: string) => new Set(exercise?.muscles.filter((m) => m.role === role).map((m) => m.region_code))
  const mainZones = zones('primary')
  const muscles = [...[...mainZones].map((zone) => ({ zone, level: 3 })), ...[...zones('secondary')].filter((zone) => !mainZones.has(zone)).map((zone) => ({ zone, level: 1 }))]
  return (
    <Screen>
      <Pad gap={16}>
        <View style={{ marginLeft: -12 }}><RoundButton icon="left" label={t(training?.workout.id === id ? 'exercise.backTraining' : 'exercise.back')} onPress={goBack} /></View>
        <Text kind="title" style={{ fontSize: 28, lineHeight: 32 }}>{exercise?.name ?? t(item.type === 'transition' ? 'workout.transition' : 'workout.noName')}</Text>
        {stats.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {stats.map((s) => <View key={s.label} style={{ flexGrow: 1, flexBasis: '30%', padding: 14, borderRadius: 24, backgroundColor: colors.soft }}><Text kind="small" tone="mute">{s.label}</Text><Text kind="wide" style={{ fontSize: 19, lineHeight: 24 }}>{s.value}</Text></View>)}
          </View>
        )}
        {note && <Note title={t('exercise.coachNote', { name: coach })} text={note.text} />}
        {how !== '' && <View style={{ borderRadius: 24, padding: 18, backgroundColor: colors.surface }}><Text kind="strong">{item.tempo && tempo ? t('exercise.tempo', { tempo: item.tempo.join('-') }) : t('exercise.how')}</Text><Text>{how}</Text></View>}
        {lines.length > 0 && (
          <View><Text kind="subtitle" role="heading">{t('exercise.each')}</Text>
            {lines.map((line, i) => <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line }}><Text>{t('exercise.set', { n: i + 1 })}</Text><Text kind="strong" style={{ flexShrink: 1, textAlign: 'right' }}>{line}</Text></View>)}
          </View>
        )}
        {video && <Button label={t('exercise.video')} icon="play" tone="now" onPress={() => Linking.openURL(video)} />}
        {canSend && <Button tone="soft" label={t('chat.send', { name: coach })} busy={isOpening} onPress={() => startChat(workout.tenantId, coach, t('chat.video', { name: coach, exercise: exercise?.name, workout: workout.title }))} />}
        {error !== '' && <Note text={error} />}
        <Segmented label={t('exercise.tabs')} value={tab} onChange={setTab} options={(['technique', 'muscles'] as const).map((value) => ({ value, label: t(`exercise.${value}`) }))} />
        {tab === 'muscles' ? <Muscles list={muscles} />
          : steps.length ? steps.map((step, i) => <View key={i} style={{ flexDirection: 'row', gap: 14 }}><View style={{ minWidth: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.now }}><Text kind="strong" maxFontSizeMultiplier={1.2} tone="night">{i + 1}</Text></View><Text style={{ flex: 1, paddingTop: 4 }}>{step.replace(/^\d+[.)]\s*/, '')}</Text></View>)
            : <Text tone="mute">{t('exercise.noTechnique')}</Text>}
        <Button label={t(training?.workout.id === id ? 'exercise.backTraining' : 'exercise.back')} onPress={goBack} />
      </Pad>
    </Screen>
  )
}
