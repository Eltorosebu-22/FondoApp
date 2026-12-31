import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import type { ScoreValues } from '../types/TrainingInterface'
import type { BlockInterface } from '../types/WorkoutInterface'
import { Button } from '../ui/Button'
import { NumberStep } from '../ui/NumberStep'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { scoreText } from '../utils/training'
import { blockText } from '../utils/workout'

// Bloques de corrido: se anota la marca, no serie por serie.
export const ScoreEntry = ({ block, score }: { block: BlockInterface; score: ScoreValues | undefined }) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { startScore } = useTrainingStore()
  const isTimed = block.base_type === 'for_time'
  const [isEditing, setIsEditing] = useState(score === undefined)
  // Un AMRAP empieza vacío: no se supone cuántas rondas hizo.
  const [values, setValues] = useState<ScoreValues>(score ?? (!isTimed && block.base_type !== 'amrap' && block.parameters?.rounds ? { rounds: block.parameters.rounds } : {}))
  const [clock, setClock] = useState({ min: score?.duration_ms === undefined ? undefined : Math.floor(score.duration_ms / 60_000), sec: score?.duration_ms === undefined ? undefined : Math.round(score.duration_ms / 1000) % 60 })
  const time = ((clock.min ?? 0) * 60 + (clock.sec ?? 0)) * 1000
  const final: ScoreValues = isTimed ? { duration_ms: time } : values
  const isReady = isTimed ? time > 0 : values.rounds !== undefined || values.reps !== undefined
  return (
    <View style={{ gap: 12 }}>
      <View style={{ borderRadius: 28, padding: 20, gap: 4, backgroundColor: colors.primary }}>
        <Text kind="wide" tone="white" role="heading">{block.name}</Text>
        <Text kind="strong" tone="white">{!isEditing && score ? scoreText(score) : blockText(block)}</Text>
      </View>
      {isEditing ? <>
        <View style={{ borderRadius: 28, padding: 15, gap: 18, backgroundColor: colors.soft }}>
          {isTimed ? <>
            <NumberStep label={t('measures.minutes')} jump={1} max={1439} value={clock.min} onChange={(min) => setClock({ ...clock, min })} />
            <NumberStep label={t('measures.seconds')} jump={1} max={59} value={clock.sec} onChange={(sec) => setClock({ ...clock, sec })} />
          </> : <>
            <NumberStep label={t('measures.rounds')} jump={1} max={1000} value={values.rounds} onChange={(rounds) => setValues({ ...values, rounds })} />
            {block.base_type === 'amrap' && <NumberStep label={t('measures.extraReps')} jump={1} max={10_000} value={values.reps} onChange={(reps) => setValues({ ...values, reps })} />}
          </>}
        </View>
        <Button tone="now" label={t('train.save')} disabled={!isReady} onPress={() => { startScore(block.key, final); setIsEditing(false) }} />
      </> : <Button tone="text" label={t('train.edit')} onPress={() => setIsEditing(true)} />}
    </View>
  )
}
