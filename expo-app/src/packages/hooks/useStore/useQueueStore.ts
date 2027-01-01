import Constants from 'expo-constants'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AppState, Platform } from 'react-native'
import { planSlice } from '@/packages/store/slices/plan.slice'
import { queueSlice } from '@/packages/store/slices/queue.slice'
import { store, useAppDispatch, useAppSelector } from '@/packages/store/store'
import { supaSetConsent } from '@/packages/supabase/services/apiAccount'
import { supaMinVersion, supaRecordMax, supaSaveLog } from '@/packages/supabase/services/apiLogs'
import type { ConsentInterface, LogInterface, NewMax } from '@/packages/types/TrainingInterface'
import { unwrap, type AppError } from '@/packages/utils/result'
import { asMax } from '@/packages/utils/training'
import { isOlder } from '@/packages/utils/version'

const RETRY_MS = 30_000
// Rechazos de la base: mandarlo igual otra vez daría lo mismo.
const REJECTED = ['22023', '23505', '23514', 'PT409', '42501', 'P0002']
let isSending = false

export const useQueueStore = () => {
  const dispatch = useAppDispatch()
  const userId = useAppSelector((s) => s.session.user?.id)
  const all = useAppSelector((s) => s.queue.list)
  // En un teléfono compartido, cada quien ve y manda solo lo suyo.
  const pending = useMemo(() => all.filter((p) => p.userId === userId), [all, userId])

  const startQueue = (log: LogInterface, maxes: NewMax[], version = 0, consent?: ConsentInterface) => { if (userId) dispatch(queueSlice.actions.add({ userId, log, maxes, version, consent, isSent: false, error: null })) }
  const startRetry = (id: string) => dispatch(queueSlice.actions.fail({ id, error: null }))
  const startDrop = (id: string) => dispatch(queueSlice.actions.remove(id))
  return { pending, startQueue, startRetry, startDrop }
}

// Una sola vez, en la raíz: manda lo pendiente al terminar, al volver a la app y cada 30 segundos mientras quede algo.
export const useQueueSender = () => {
  const dispatch = useAppDispatch()
  const { pending } = useQueueStore()
  const [mustUpdate, setMustUpdate] = useState(false)
  const waiting = pending.filter((p) => p.error === null).length

  const startSend = useCallback(async () => {
    if (isSending) return
    isSending = true
    try {
      // Con una versión vieja no se manda nada: el formato pudo cambiar (ADR-029).
      const min = Platform.OS === 'web' ? null : unwrap(await supaMinVersion(Platform.OS))
      if (min && isOlder(Constants.expoConfig?.version ?? '0', min)) return setMustUpdate(true)
      const { user: person, closesAt } = store.getState().session
      if (closesAt) return
      const user = person?.id
      for (const { log, maxes = [], version = 0, consent, isSent, userId, error } of store.getState().queue.list) {
        if (error !== null || userId !== user) continue
        try {
          if (!isSent && consent) unwrap(await supaSetConsent(consent))
          if (!isSent) unwrap(await supaSaveLog(log, version))
          dispatch(queueSlice.actions.sent(log.id))
          for (const max of maxes) unwrap(await supaRecordMax(max))
          const plan = store.getState().plan.data
          if (plan) dispatch(planSlice.actions.patch({ ...(consent && { consent: consent.granted }), workouts: plan.workouts.map((w) => (w.id === log.assignment_id ? { ...w, status: 'completed' } : w)), maxes: [...maxes.map(asMax), ...plan.maxes] }))
          dispatch(queueSlice.actions.remove(log.id))
        } catch (raw) {
          const { code, message } = raw as AppError
          if (!REJECTED.includes(code)) return // Sin señal o sin servicio: sigue en espera.
          dispatch(queueSlice.actions.fail({ id: log.id, error: message }))
        }
      }
    } catch {
      // Sin señal: se intenta en la siguiente vuelta.
    } finally {
      isSending = false
    }
  }, [dispatch])

  useEffect(() => {
    if (!waiting) return
    const first = setTimeout(startSend, 0)
    const timer = setInterval(startSend, RETRY_MS)
    const watch = AppState.addEventListener('change', (state) => { if (state === 'active') startSend() })
    return () => { clearTimeout(first); clearInterval(timer); watch.remove() }
  }, [waiting, startSend])
  return { mustUpdate }
}
