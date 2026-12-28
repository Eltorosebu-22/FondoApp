import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaCopyWorkout, supaCreateWorkout, supaDeleteWorkout } from '@/packages/supabase/services/apiWorkouts'
import { workoutsSlice, type WorkoutsInterface } from '@/packages/store/slices/workouts.slice'
import type { WorkoutInterface } from '@/packages/types/WorkoutInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useWorkoutsStore = (initial: WorkoutsInterface) => {
  const router = useRouter()
  const t = useTranslations('workouts')
  const { data, save, isBusy } = useSection(workoutsSlice, (s) => s.workouts.data, initial)
  const startCreate = (title: string, discipline: string) => save('create', async () => {
    const id = crypto.randomUUID()
    unwrap(await supaCreateWorkout(browserDb(), id, title, discipline))
    router.push(`/rutinas/${id}`)
  })
  const startCopy = (workout: WorkoutInterface) => save(workout.id, async () => { unwrap(await supaCopyWorkout(browserDb(), workout.id, crypto.randomUUID())) }, t('copied', { name: workout.title }))
  const startDelete = (workout: WorkoutInterface) => save(workout.id, async () => { unwrap(await supaDeleteWorkout(browserDb(), workout.id, !workout.deleted)) }, t(workout.deleted ? 'restored' : 'deleted', { name: workout.title }))
  return { data, isBusy, startCreate, startCopy, startDelete }
}
