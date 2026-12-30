import { useEffect } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaReadLastResults, supaReadMaxes } from '@/packages/supabase/services/apiDelivery'
import { addTimes, chooseAthlete } from '@/packages/store/slices/lastResults.slice'
import type { BuilderInterface } from '@/packages/types/WorkoutInterface'
import { unwrap } from '@/packages/utils/result'
import { allItems } from '@/packages/utils/workout'
import { useAppDispatch, useAppSelector, useAppStore, useReduxStore } from './useAppStore'

// Lo último que hizo un atleta en los ejercicios de esta rutina. No cambia la rutina.
export const useLastResultsStore = (builder: BuilderInterface, timezone: string) => {
  const dispatch = useAppDispatch()
  const { getState } = useReduxStore()
  const { fail } = useAppStore()
  const { workoutId, athleteId, times, maxes } = useAppSelector((s) => s.lastResults)
  const owner = builder.athlete?.id ?? null
  const isMine = workoutId === builder.id
  const chosen = isMine ? athleteId : owner

  // Cada rutina empieza en "Nadie"; la copia de un atleta, con sus datos.
  useEffect(() => { if (!isMine) dispatch(chooseAthlete({ workoutId: builder.id, athleteId: owner })) }, [builder.id, dispatch, isMine, owner])

  // Solo se piden los ejercicios que faltan: al agregar uno no se repite lo demás.
  const missing = isMine && athleteId ? [...new Set(allItems(builder.draft.content).map((i) => i.exercise_id).filter((id) => id !== undefined))].filter((id) => !(id in times)).sort().join() : ''
  useEffect(() => {
    if (!missing || !athleteId) return
    const exerciseIds = missing.split(',')
    const start = async () => {
      try {
        const needsMaxes = getState().lastResults.maxes === null
        const [found, all] = await Promise.all([supaReadLastResults(browserDb(), athleteId, exerciseIds, timezone), needsMaxes ? supaReadMaxes(browserDb(), athleteId, timezone) : null])
        const latest: Record<string, number> = {}
        // Vienen del más nuevo al más viejo: vale el primero de cada ejercicio.
        for (const max of all ? unwrap(all) : []) latest[max.exerciseId] ??= max.grams
        dispatch(addTimes({ athleteId, exerciseIds, times: unwrap(found), maxes: all && latest }))
      } catch (error) { fail(error) }
    }
    void start()
  }, [athleteId, dispatch, fail, getState, missing, timezone])

  const choose = (id: string | null) => { dispatch(chooseAthlete({ workoutId: builder.id, athleteId: id })) }
  return { athleteId: chosen, choose, timesOf: (exerciseId?: string) => (isMine && exerciseId ? times[exerciseId] : undefined), maxOf: (exerciseId?: string) => (isMine && maxes && exerciseId ? maxes[exerciseId] ?? null : undefined) }
}
