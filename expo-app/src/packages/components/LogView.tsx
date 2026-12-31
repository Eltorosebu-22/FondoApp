import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useHistoryStore } from '../hooks/useStore/useHistoryStore'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useQueueStore } from '../hooks/useStore/useQueueStore'
import { useRemovalStore } from '../hooks/useStore/useRemovalStore'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import { Button, RoundButton } from '../ui/Button'
import { Note, Pad, Screen } from '../ui/Layout'
import { Stats } from '../ui/Stats'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { longDay, today } from '../utils/dates'
import { pendingAsDone } from '../utils/history'
import { goBack } from '../utils/navigation'
import { scoreText, setText } from '../utils/training'
import { durationText } from '../utils/workout'

const KG = { weight: 'kg', distance: 'km', weekStart: 'monday' } as const

export const LogView = ({ id }: { id: string }) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { history, isSaving, error, startEdit } = useHistoryStore()
  const { plan, coachName } = usePlanStore()
  const { pending } = useQueueStore()
  const { training } = useTrainingStore()
  const { startRemove } = useRemovalStore()
  const [isAsking, setIsAsking] = useState(false)
  const [now] = useState(() => Date.now())
  const waiting = pending.find((p) => p.log.id === id)
  const log = waiting ? pendingAsDone(waiting.log) : history?.logs.find((l) => l.id === id)
  if (!log) return <Screen><Pad gap={12}><RoundButton icon="left" label={t('back')} onPress={goBack} /><Text kind="title">{t('history.missing')}</Text></Pad></Screen>

  const units = plan?.units ?? KG
  const coach = log.tenantId ? coachName(log.tenantId) : ''
  const felt = Object.entries(log.felt).sort((a, b) => b[1] - a[1])
  const canEdit = !waiting && Date.parse(log.editableUntil) > now
  const line = { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line } as const
  return (
    <Screen>
      <Pad gap={16}>
        <View style={{ marginLeft: -12 }}><RoundButton icon="left" label={t('history.back')} onPress={goBack} /></View>
        <View><Text kind="title">{log.title}</Text><Text tone="mute">{[longDay(today(new Date(log.completedAt))), coach && t('today.with', { name: coach })].filter(Boolean).join(', ')}</Text></View>
        <Stats list={[{ label: t('finish.time'), value: durationText(Math.max(1, Math.round(log.seconds / 60)) * 60_000) }, { label: t('workout.exercises'), value: t('finish.of', { n: log.items.length, total: log.itemsTotal }) }, { label: t('history.effort'), value: log.rpe === null ? '–' : t('finish.level', { n: log.rpe }) }]} />
        {log.scores.map((s) => <View key={s.block_key} style={line}><Text kind="strong" style={{ flex: 1 }}>{s.name ?? t('history.score')}</Text><Text>{scoreText(s)}</Text></View>)}
        {log.items.map((item) => {
          const sets = log.sets.filter((s) => s.itemKey === item.key)
          return (
            <View key={item.key}>
              <Text kind="subtitle" role="heading">{item.name}</Text>
              {sets.length ? sets.map((s, i) => <View key={i} style={line}><Text>{t('exercise.set', { n: i + 1 })}</Text><Text kind="strong" style={{ flex: 1, textAlign: 'right' }}>{setText(s.values, units) || t('today.done')}</Text></View>) : <Text tone="mute">{t('history.noSets')}</Text>}
            </View>
          )
        })}
        {log.notes !== '' && <Note title={t('history.note')} text={log.notes} />}
        {felt.length > 0 && <Text><Text kind="strong">{t('felt.yours')}</Text> {felt.map(([zone, level]) => `${t(`zones.${zone}`)} (${t(`felt.levels.${level}`).toLowerCase()})`).join(', ')}</Text>}
        {error !== '' && <Note tone="err" text={error} />}
        {waiting ? <Text tone="mute">{t('history.waitEdit')}</Text> : !canEdit ? <Text tone="mute">{t('history.closed')}</Text> : isAsking ? <>
          <Text kind="subtitle" role="heading">{t('history.deleteTitle')}</Text><Text>{t(log.assignmentId ? 'history.deleteText' : 'history.deleteForever')}</Text>
          <Button label={t('history.deleteYes')} tone="soft" onPress={() => { startRemove(log); goBack() }} /><Button label={t('finish.keep')} tone="text" onPress={() => setIsAsking(false)} />
        </> : <>
          {training ? <Note title={t('train.otherTitle', { title: training.workout.title })} text={t('history.otherText')} /> : <Button label={t('history.edit')} busy={isSaving} onPress={async () => { if (await startEdit(log)) router.push('/terminar') }} />}
          <Button label={t('history.delete')} tone="text" onPress={() => setIsAsking(true)} />
        </>}
      </Pad>
    </Screen>
  )
}
