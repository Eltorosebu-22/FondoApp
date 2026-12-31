import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import type { UnitsInterface } from '../types/SessionInterface'
import type { TrainingInterface } from '../types/TrainingInterface'
import { Button, RoundButton } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Pad, Screen } from '../ui/Layout'
import { NavIcon } from '../ui/NavIcon'
import { Segmented } from '../ui/Segmented'
import { Text } from '../ui/Text'
import { GUTTER, useTheme } from '../ui/theme'
import { goBack } from '../utils/navigation'
import { chosen, isStepDone, isStepFull, stepsOf, type Step } from '../utils/training'
import { amountText, blockText, howLines, loadText, maxOf, restText, tempoText } from '../utils/workout'
import { RestBar } from './RestBar'
import { ScoreEntry } from './ScoreEntry'
import { SetEntry } from './SetEntry'

const KG: UnitsInterface = { weight: 'kg', distance: 'km', weekStart: 'monday' }

export const TrainView = () => {
  const { t } = useTranslation()
  const { training } = useTrainingStore()
  if (!training) return <Screen><Pad gap={12}><RoundButton icon="left" label={t('back')} onPress={goBack} /><Text kind="title">{t('train.noneTitle')}</Text><Text>{t('train.noneText')}</Text></Pad></Screen>
  return <Training training={training} />
}

const Training = ({ training }: { training: TrainingInterface }) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { bottom } = useSafeAreaInsets()
  const { plan } = usePlanStore()
  const { mode, restUntil, startMode, startStep, startSeen, startSwap } = useTrainingStore()
  const units = plan?.units ?? KG
  const maxes = plan?.maxes ?? []
  const { workout } = training
  const steps = stepsOf(workout)
  const index = Math.min(training.step, steps.length - 1)
  const step = steps[index]
  const next = steps[index + 1]
  const nameOf = (id?: string) => workout.exercises.find((e) => e.id === id)?.name
  const titleOf = (s: Step) => (s.item ? nameOf(chosen(s.item, training.swapped).exercise_id) ?? t(s.item.type === 'transition' ? 'workout.transition' : 'workout.noName') : s.block.name)
  const { edit } = training
  // Al corregir se viene de esa pantalla: se regresa a ella, sin abrir otra.
  const finish = () => (edit ? router.dismissTo('/terminar') : router.push('/terminar'))
  const go = () => (next ? startStep(index + 1) : finish())
  const { block } = step
  const item = step.item && chosen(step.item, training.swapped)
  const what = (i: NonNullable<Step['item']>) => [amountText(i, units), !i.set_list && loadText(i.load, units, maxOf(maxes, i.exercise_id))].filter(Boolean)
  const note = plan?.notes.find((n) => n.exerciseId === item?.exercise_id && n.tenantId === workout.tenantId)
  const alternative = item && nameOf(item.alternative_exercise_id)
  const hasNext = mode === 'guided' || isStepFull(training, step)
  const tips = item ? [note?.text, item.tempo && tempoText(item.tempo), ...howLines(item), item.notes, restText(item) && t('train.rest', { time: restText(item) })].filter(Boolean).join('\n') : block.notes ?? ''

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }}>
        <Screen>
          <Pad gap={12}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -8 }}>
              <RoundButton icon="left" label={t('train.leave')} onPress={goBack} />
              {edit ? <Text kind="button">{t('train.editing')}</Text> : <Clock since={training.startedAt} />}
              <Pressable role="button" onPress={finish} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 }}><Text kind="button" tone="link">{t(edit ? 'felt.done' : 'train.finish')}</Text></Pressable>
            </View>
            <Segmented label={t('train.mode')} value={mode} onChange={startMode} options={(['sets', 'guided'] as const).map((value) => ({ value, label: t(`train.modes.${value}`) }))} />
          </Pad>
          {mode === 'sets' && <StepStrip steps={steps} index={index} training={training} titleOf={titleOf} onPick={startStep} />}
          <Pad gap={12}>
            {mode === 'guided' && <>
              <View aria-hidden style={{ flexDirection: 'row', gap: 6 }}>{steps.map((s, i) => <View key={s.key} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i === index ? colors.now : isStepDone(training, s) ? colors.link : colors.surface }} />)}</View>
              <View style={{ minHeight: 320, borderRadius: 32, padding: 20, backgroundColor: colors.night }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
                  <Text kind="strong" tone="white" style={{ flexShrink: 1 }}>{block.name}</Text>
                  <Text kind="small" tone="white">{t('train.position', { n: index + 1, total: steps.length })}</Text>
                </View>
                <Text kind="title" tone="white" style={{ fontSize: 28, lineHeight: 33, marginBottom: 'auto', paddingBottom: 24 }}>{titleOf(step)}</Text>
                {item ? what(item).map((line, i) => <Text key={i} kind="title" tone={i ? 'white' : 'now'} style={i ? { fontSize: 30, lineHeight: 36 } : { fontSize: 44, lineHeight: 50 }}>{line}</Text>) : <Text kind="title" tone="now">{blockText(block)}</Text>}
              </View>
            </>}
            {!item && <BlockItems step={step} nameOf={nameOf} what={(i) => what(i).join(', ')} />}
            {mode === 'sets' && (item
              ? <SetEntry key={`${step.key}-${item.exercise_id}-${training.sets[step.key]?.length ?? 0}`} item={item} title={titleOf(step)} units={units} maxes={maxes} sets={training.sets[step.key] ?? []} isLast={!next} />
              : <ScoreEntry key={step.key} block={block} score={training.scores[block.key]} />)}
            {tips !== '' && <View style={{ borderRadius: 24, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: colors.note }}>{note && <Text kind="strong">{t('exercise.coachNote', { name: t('train.yourCoach') })}</Text>}<Text>{tips}</Text></View>}
            {item && <Button tone="text" label={t('train.how')} onPress={() => router.push({ pathname: '/rutina/[id]/[item]', params: { id: workout.id, item: item.key } })} />}
            {alternative && item && <Button tone="text" label={t(training.swapped.includes(item.key) ? 'train.unswap' : 'train.swap', { name: alternative })} onPress={() => startSwap(item.key)} />}
            {next && <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}><Text tone="mute">{t('train.next')}</Text><Text kind="strong" style={{ flexShrink: 1, textAlign: 'right' }}>{titleOf(next)}</Text></View>}
          </Pad>
        </Screen>
      </View>
      {(restUntil > 0 || hasNext) && <View style={{ gap: 10, paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: Math.max(bottom, 16), width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        {restUntil > 0 && <RestBar key={restUntil} until={restUntil} />}
        {hasNext && <View style={{ flexDirection: 'row', gap: 10 }}>
          {index > 0 && mode === 'guided' && <Pressable role="button" aria-label={t('train.previous')} onPress={() => startStep(index - 1)} style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.surfaceDown : colors.surface })}><Icon name="left" size={18} /></Pressable>}
          <View style={{ flex: 1 }}><Button tone="now" label={t(next ? 'train.nextStep' : edit ? 'felt.done' : 'train.finishAll')} onPress={() => { if (mode === 'guided') startSeen(step.key); go() }} /></View>
        </View>}
      </View>}
    </View>
  )
}

const Clock = ({ since }: { since: number }) => {
  const [now, setNow] = useState(since)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0)
    const timer = setInterval(tick, 1000)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [])
  const s = Math.max(0, Math.floor((now - since) / 1000))
  const text = `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><NavIcon name="appointments" size={18} /><Text kind="button" style={{ fontVariant: ['tabular-nums'] }}>{text}</Text></View>
}

const StepStrip = ({ steps, index, training, titleOf, onPick }: { steps: Step[]; index: number; training: TrainingInterface; titleOf: (s: Step) => string; onPick: (i: number) => void }) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const list = useRef<ScrollViewInstance>(null)
  useEffect(() => { list.current?.scrollTo({ x: Math.max(0, index * 78 - 100), animated: true }) }, [index])
  return (
    <ScrollView ref={list} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 8 }}>
      {steps.map((s, i) => {
        const isDone = isStepFull(training, s)
        return (
          <Pressable key={s.key} role="button" aria-current={i === index ? 'step' : undefined} aria-label={[`${i + 1}`, titleOf(s), isDone && t('today.done')].filter(Boolean).join(', ')} onPress={() => onPick(i)} style={{ width: 70, alignItems: 'center', gap: 4 }}>
            <View style={{ padding: 3, borderRadius: 22, borderWidth: 3, borderColor: i === index ? colors.link : 'transparent' }}>
              <View style={{ width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}><Text kind="wide" maxFontSizeMultiplier={1} style={{ fontSize: 20, lineHeight: 24 }}>{i + 1}</Text></View>
              {isDone && <View style={{ position: 'absolute', right: -4, bottom: -4, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0a5c3b' }}><Icon name="check" size={13} color={colors.white} /></View>}
            </View>
            <Text kind="label" numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ textAlign: 'center', lineHeight: 18 }}>{titleOf(s)}</Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

const BlockItems = ({ step, nameOf, what }: { step: Step; nameOf: (id?: string) => string | undefined; what: (i: NonNullable<Step['item']>) => string }) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  return <View>{step.block.items.map((i) => <View key={i.key} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.line }}><Text kind="strong" style={{ flex: 1 }}>{nameOf(i.exercise_id) ?? t(i.type === 'transition' ? 'workout.transition' : 'workout.noName')}</Text><Text style={{ maxWidth: '50%', textAlign: 'right' }}>{what(i)}</Text></View>)}</View>
}
