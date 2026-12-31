import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import { MaxOffers } from './MaxOffers'
import { Muscles } from '../ui/BodyMap'
import { Button, RoundButton } from '../ui/Button'
import { Field } from '../ui/Field'
import { Note, Pad, Screen } from '../ui/Layout'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { goBack } from '../utils/navigation'
import { chosen, endOf, isStepDone, isStepFull, maxOffers, stepsOf } from '../utils/training'
import { durationText, musclesOf } from '../utils/workout'

export const FinishView = () => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { plan, coachName } = usePlanStore()
  const { training, startFinish, startDiscard } = useTrainingStore()
  const [rpe, setRpe] = useState<number | null>(null)
  const [notes, setNotes] = useState('')
  const [accepted, setAccepted] = useState<string[]>([])
  const [isAsking, setIsAsking] = useState(false)
  const [now] = useState(() => Date.now())
  if (!training) return <Screen><Pad gap={12}><RoundButton icon="left" label={t('back')} onPress={goBack} /><Text kind="title">{t('train.noneTitle')}</Text></Pad></Screen>

  const { workout } = training
  const steps = stepsOf(workout)
  const done = steps.filter((s) => isStepDone(training, s))
  const isWhole = steps.every((s) => isStepFull(training, s))
  const sets = Object.values(training.sets).reduce((sum, list) => sum + list.length, 0)
  const minutes = Math.max(1, Math.round((endOf(training, now) - training.startedAt) / 60_000))
  const stats = [
    { label: t('finish.time'), value: durationText(minutes * 60_000) },
    { label: t('workout.exercises'), value: t('finish.of', { n: done.length, total: steps.length }) },
    { label: t('exercise.sets'), value: sets ? String(sets) : '–' },
  ]
  const offers = plan ? maxOffers(training, plan.maxes, plan.units) : []
  const felt = Object.entries(training.felt ?? {}).sort((a, b) => b[1] - a[1])
  const leave = (action: () => void) => { router.dismissTo('/'); action() }
  return (
    <Screen>
      <Pad gap={16}>
        <View style={{ marginLeft: -12 }}><RoundButton icon="left" label={t('finish.back')} onPress={goBack} /></View>
        <View><Text kind="title">{t(isWhole ? 'finish.whole' : 'finish.part')}</Text><Text tone="mute">{workout.title}, {t('today.with', { name: coachName(workout.tenantId) })}</Text></View>
        {done.length === 0 ? <Note title={t('finish.emptyTitle')} text={t('finish.emptyText')} /> : <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{stats.map((s) => <View key={s.label} style={{ flexGrow: 1, flexBasis: '30%', padding: 14, borderRadius: 24, backgroundColor: colors.soft }}><Text kind="small" tone="mute">{s.label}</Text><Text kind="wide" style={{ fontSize: 19, lineHeight: 24 }}>{s.value}</Text></View>)}</View>
          <Text kind="subtitle" role="heading">{t('finish.hard')}</Text>
          <View role="radiogroup" aria-label={t('finish.hard')} style={{ gap: 6 }}>
            {[0, 5].map((from) => <View key={from} style={{ flexDirection: 'row', gap: 6 }}>{[1, 2, 3, 4, 5].map((n) => n + from).map((n) => (
              <Pressable key={n} role="radio" aria-checked={rpe === n} aria-label={t('finish.level', { n })} onPress={() => setRpe(rpe === n ? null : n)} style={{ flex: 1, minHeight: 48, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: rpe === n ? colors.primary : colors.surface }}><Text kind="button" maxFontSizeMultiplier={1.3} tone={rpe === n ? 'white' : 'ink'}>{n}</Text></Pressable>
            ))}</View>)}
            <View aria-hidden style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text kind="small" tone="mute">{t('finish.easy')}</Text><Text kind="small" tone="mute">{t('finish.max')}</Text></View>
          </View>
          <Field label={t('finish.note')} value={notes} onChangeText={setNotes} multiline maxLength={1000} />
          <Text kind="subtitle" role="heading">{t('finish.worked')}</Text>
          <Muscles list={musclesOf(done.flatMap((s) => (s.item ? [{ ...chosen(s.item, training.swapped), ...(training.sets[s.key]?.length && { set_list: undefined, sets: training.sets[s.key].length }) }] : s.block.items)), workout.exercises)} />
          {felt.length > 0 && <Text><Text kind="strong">{t('felt.yours')}</Text> {felt.map(([zone, level]) => `${t(`zones.${zone}`)} (${t(`felt.levels.${level}`).toLowerCase()})`).join(', ')}</Text>}
          <Button tone="soft" label={t(felt.length ? 'felt.change' : 'felt.mark')} onPress={() => router.push('/sentir')} />
          {plan && offers.length > 0 && <MaxOffers offers={offers} accepted={accepted} units={plan.units} onToggle={(id) => setAccepted(accepted.includes(id) ? accepted.filter((a) => a !== id) : [...accepted, id])} />}
          <Button label={t('finish.save')} onPress={() => leave(() => startFinish(rpe, notes, offers.filter((o) => accepted.includes(o.exerciseId))))} />
        </>}
        {isAsking ? <View style={{ gap: 8 }}><Text kind="subtitle" role="heading">{t('finish.dropTitle')}</Text><Text>{t('finish.dropText')}</Text><Button tone="soft" label={t('finish.dropYes')} onPress={() => leave(startDiscard)} /><Button tone="text" label={t('finish.keep')} onPress={() => setIsAsking(false)} /></View>
          : <Button tone="text" label={t('finish.drop')} onPress={() => setIsAsking(true)} />}
      </Pad>
    </Screen>
  )
}
