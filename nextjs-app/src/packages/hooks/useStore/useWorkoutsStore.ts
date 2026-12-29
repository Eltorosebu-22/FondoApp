import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaReadCatalog } from '@/packages/supabase/services/apiCatalog'
import { supaCopyWorkout, supaCreateWorkout, supaDeleteWorkout, supaSaveWorkout } from '@/packages/supabase/services/apiWorkouts'
import { workoutsSlice, type WorkoutsInterface } from '@/packages/store/slices/workouts.slice'
import type { CatalogInterface, DraftInterface, WorkoutInterface } from '@/packages/types/WorkoutInterface'
import { readClaims } from '@/packages/utils/claims'
import { unwrap } from '@/packages/utils/result'
import { useSessionStore } from './useSessionStore'
import { useSection } from './useSection'

export const useWorkoutsStore = (initial: WorkoutsInterface) => {
  const router = useRouter()
  const t = useTranslations('workouts')
  const unit = useSessionStore().session?.weightUnit ?? 'kg'
  const { data, save, importAll, isBusy } = useSection(workoutsSlice, (s) => s.workouts.data, initial)
  const startCreate = (title: string, discipline: string) => save('create', async () => {
    const id = crypto.randomUUID()
    unwrap(await supaCreateWorkout(browserDb(), id, title, discipline))
    router.push(`/rutinas/${id}`)
  })
  // Solo se piden al importar: la lista de rutinas no los necesita.
  const startReadCatalog = async (): Promise<{ catalog: CatalogInterface; unit: 'kg' | 'lb' } | null> => {
    const db = browserDb()
    const claims = readClaims((await db.auth.getSession()).data.session?.access_token)
    if (!claims?.tenantId) return null
    const { data: catalog } = await supaReadCatalog(db, claims.tenantId)
    return catalog && { catalog, unit }
  }
  const startImport = (drafts: DraftInterface[], onStep: (done: number) => void) => importAll('import', drafts, async (draft) => {
    const id = crypto.randomUUID()
    const made = await supaCreateWorkout(browserDb(), id, draft.title, draft.discipline)
    if (made.error) return made
    const saved = await supaSaveWorkout(browserDb(), id, 1, draft)
    if (saved.error) await supaDeleteWorkout(browserDb(), id, true) // Sin sus ejercicios no sirve: va a Borradas.
    return saved
  }, onStep)
  const startCopy = (workout: WorkoutInterface) => save(workout.id, async () => { unwrap(await supaCopyWorkout(browserDb(), workout.id, crypto.randomUUID())) }, t('copied', { name: workout.title }))
  const startDelete = (workout: WorkoutInterface) => save(workout.id, async () => { unwrap(await supaDeleteWorkout(browserDb(), workout.id, !workout.deleted)) }, t(workout.deleted ? 'restored' : 'deleted', { name: workout.title }))
  return { data, isBusy, startCreate, startImport, startReadCatalog, startCopy, startDelete }
}
