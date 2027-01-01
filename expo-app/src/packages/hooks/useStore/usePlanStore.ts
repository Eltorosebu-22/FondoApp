import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { closing } from '@/packages/store/slices/session.slice'
import { planSlice } from '@/packages/store/slices/plan.slice'
import { store, useAppDispatch, useAppSelector } from '@/packages/store/store'
import { supaJoinCoach, supaReadPlan } from '@/packages/supabase/services/apiPlan'
import type { AssignmentInterface } from '@/packages/types/PlanInterface'
import { asMax } from '@/packages/utils/training'
import { addDays, today, weekOf } from '@/packages/utils/dates'
import { describeError } from '@/packages/utils/errors'
import { unwrap, type AppError } from '@/packages/utils/result'

const FRESH_MS = 60_000
const SLOW_MS = 6_000
const JOIN_ERRORS = ['invalid_code', 'coach_full']
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

export const usePlanStore = () => {
  const dispatch = useAppDispatch()
  const { t } = useTranslation()
  const saved = useAppSelector((s) => s.plan.data)
  const queue = useAppSelector((s) => s.queue.list)
  const activeId = useAppSelector((s) => (s.training.active?.edit ? undefined : s.training.active?.workout.id))
  const userId = useAppSelector((s) => s.session.user?.id)
  // Lo hecho en el teléfono cuenta de inmediato, aunque todavía no llegue a la base.
  const plan = useMemo(() => saved && {
    ...saved,
    consent: queue.filter((p) => p.userId === userId && p.consent).at(-1)?.consent?.granted ?? saved.consent ?? null,
    // El más nuevo primero: es el que vale.
    maxes: [...queue.filter((p) => p.userId === userId).flatMap((p) => p.maxes ?? []).map(asMax).reverse(), ...saved.maxes],
    workouts: saved.workouts.map((w): AssignmentInterface => (queue.some((p) => p.log.assignment_id === w.id) ? { ...w, status: 'completed' } : w.id === activeId ? { ...w, status: 'in_progress' } : w)),
  }, [saved, queue, activeId, userId])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [isJoining, setIsJoining] = useState(false)
  const [joinError, setJoinError] = useState('')

  // Esta semana completa y la próxima. Si falla, se queda lo último que se leyó.
  const startRead = useCallback(async (force = true) => {
    const known = store.getState().plan.data
    if (!userId || (!force && known && Date.now() - known.readAt < FRESH_MS)) return
    setIsLoading(true)
    // Sin señal, renovar la sesión se reintenta por medio minuto: se avisa antes. Si al final contesta, el aviso se quita.
    const slow = setTimeout(() => { setError(t('error.network')); setIsLoading(false) }, SLOW_MS)
    try {
      const day = today()
      const from = [weekOf(day, 'monday'), weekOf(day, 'sunday')].sort()[0]
      const data = unwrap(await supaReadPlan(userId, from, addDays(from, 14)))
      // Pudo salir de su cuenta mientras se leía.
      if (store.getState().session.user?.id !== userId) return
      dispatch(planSlice.actions.load({ ...data, readAt: Date.now() }))
      setError('')
    } catch (raw) {
      const { code, message } = raw as AppError
      if (code === 'closing') { dispatch(closing(message)); return }
      const found = describeError(raw)
      setError('text' in found ? found.text : t(`error.${found.key}`))
    } finally {
      clearTimeout(slow)
      setIsLoading(false)
    }
  }, [dispatch, t, userId])

  // Los demás módulos se enteran del nuevo coach en segundos: se vuelve a leer hasta que aparezca.
  const startJoin = async (code: string) => {
    setIsJoining(true)
    setJoinError('')
    try {
      const result = unwrap(await supaJoinCoach(code.trim()))
      if (result !== 'joined') return setJoinError(t(`join.${JOIN_ERRORS.includes(result) ? result : 'other'}`))
      const before = store.getState().plan.data?.coaches.length ?? 0
      for (let i = 0; i < 8 && (store.getState().plan.data?.coaches.length ?? 0) <= before; i++) {
        await pause(1500)
        await startRead()
      }
    } catch (raw) {
      const found = describeError(raw)
      setJoinError('text' in found ? found.text : t(found.key === 'network' ? 'login.errors.network' : `error.${found.key}`))
    } finally {
      setIsJoining(false)
    }
  }
  const coachName = (tenantId: string) => plan?.coaches.find((c) => c.tenantId === tenantId)?.name ?? ''
  return { plan, isLoading, error, isJoining, joinError, coachName, startRead, startJoin }
}
