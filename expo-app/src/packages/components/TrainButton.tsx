import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import type { AssignmentInterface } from '../types/PlanInterface'
import { Button } from '../ui/Button'
import { Note } from '../ui/Layout'
import { Text } from '../ui/Text'

// Empezar, seguir o solo ver. `onOpen`: además ofrece ver la rutina (sobre la foto o la tarjeta azul).
export const TrainButton = ({ workout, onOpen }: { workout: AssignmentInterface; onOpen?: () => void }) => {
  const { t } = useTranslation()
  const { training, startTraining } = useTrainingStore()
  const isThis = training?.workout.id === workout.id
  const isOther = training !== null && !isThis
  const go = () => { if (!training) startTraining(workout); router.push('/entrenar') }
  if (workout.status === 'completed') return onOpen ? <Button tone="now" label={t('today.open')} onPress={onOpen} /> : null
  if (!onOpen && isOther) return <View style={{ gap: 8 }}><Note title={t('train.otherTitle', { title: training.workout.title })} text={t('train.otherText')} /><Button label={t('train.continueOther')} onPress={go} /></View>
  if (!onOpen) return <Button icon="play" label={t(isThis ? 'train.continue' : 'train.start')} onPress={go} />
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {!isOther && <View style={{ flex: 1 }}><Button tone="now" icon="play" label={t(isThis ? 'train.continue' : 'train.begin')} onPress={go} /></View>}
      <Pressable role="button" onPress={onOpen} style={({ pressed }) => ({ flex: 1, minHeight: 56, borderRadius: 999, borderWidth: 2, borderColor: '#ffffff', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}><Text kind="button" tone="white">{t('today.open')}</Text></Pressable>
    </View>
  )
}
