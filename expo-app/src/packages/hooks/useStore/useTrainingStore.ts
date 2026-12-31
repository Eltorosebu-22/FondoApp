import { useTranslation } from 'react-i18next'
import { trainingSlice } from '@/packages/store/slices/training.slice'
import { useAppDispatch, useAppSelector } from '@/packages/store/store'
import { supaStartWorkout } from '@/packages/supabase/services/apiLogs'
import type { AssignmentInterface } from '@/packages/types/PlanInterface'
import type { ScoreValues, SetValues, TrainingMode } from '@/packages/types/TrainingInterface'
import { newId, toLog } from '@/packages/utils/training'
import { useQueueStore } from './useQueueStore'

const { begin, discard, goTo, markSeen, pickMode, toggleSwap, writeScore, writeSets } = trainingSlice.actions

export const useTrainingStore = () => {
  const dispatch = useAppDispatch()
  const { t } = useTranslation()
  const { startQueue } = useQueueStore()
  const userId = useAppSelector((s) => s.session.user?.id)
  const { active, mode } = useAppSelector((s) => s.training)
  const training = active?.userId === userId ? active : null

  const startTraining = (workout: AssignmentInterface) => {
    if (!userId) return
    const now = Date.now()
    dispatch(begin({ logId: newId(), userId, workout, startedAt: now, lastAt: now, step: 0, sets: {}, scores: {}, seen: [], swapped: [] }))
    // Sin señal no importa: al terminar, la base acepta la copia que tuvo en pantalla.
    void supaStartWorkout(workout.id, workout.snapshotId)
  }
  const startFinish = (rpe: number | null, notes: string) => {
    if (!training) return
    // Primero queda en la cola y luego se cierra: si la app se cae en medio, no se pierde.
    startQueue(toLog(training, Date.now(), rpe, notes, t('workout.noName')))
    dispatch(discard())
  }
  return {
    training, mode, startTraining, startFinish,
    startDiscard: () => dispatch(discard()),
    startMode: (next: TrainingMode) => dispatch(pickMode(next)),
    startStep: (step: number) => dispatch(goTo(step)),
    startSets: (key: string, index: number, sets: SetValues[]) => dispatch(writeSets({ key, index, sets, at: Date.now() })),
    startScore: (key: string, score: ScoreValues) => dispatch(writeScore({ key, score, at: Date.now() })),
    startSeen: (key: string) => dispatch(markSeen({ key, at: Date.now() })),
    startSwap: (key: string) => dispatch(toggleSwap(key)),
  }
}
