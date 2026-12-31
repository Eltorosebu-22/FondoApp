import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { historySlice } from '@/packages/store/slices/history.slice'
import { planSlice } from '@/packages/store/slices/plan.slice'
import { trainingSlice } from '@/packages/store/slices/training.slice'
import { store, useAppDispatch, useAppSelector } from '@/packages/store/store'
import { supaDeleteLog, supaReadHistory, supaReadWorkout } from '@/packages/supabase/services/apiHistory'
import type { DoneLogInterface } from '@/packages/types/HistoryInterface'
import { addDays, today, weekOf } from '@/packages/utils/dates'
import { describeError } from '@/packages/utils/errors'
import { fromLog } from '@/packages/utils/history'
import { unwrap } from '@/packages/utils/result'

const PAGE = 30
const SLOW_MS = 6_000

export const useHistoryStore = () => {
  const dispatch = useAppDispatch()
  const { t } = useTranslation()
  const history = useAppSelector((s) => s.history.data)
  const userId = useAppSelector((s) => s.session.user?.id)
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const explain = useCallback((raw: unknown, offline: string) => {
    const found = describeError(raw)
    return 'text' in found ? found.text : t(found.key === 'network' ? offline : `error.${found.key}`)
  }, [t])

  const startRead = useCallback(async (limit = PAGE) => {
    if (!userId) return
    setIsLoading(true)
    const slow = setTimeout(() => { setError(t('error.network')); setIsLoading(false) }, SLOW_MS)
    try {
      const day = today()
      // Para los totales del mes y de la semana; un día de más por la zona horaria.
      const since = addDays([`${day.slice(0, 7)}-01`, weekOf(day, 'monday'), weekOf(day, 'sunday')].sort()[0], -1)
      const data = unwrap(await supaReadHistory(userId, limit, since))
      if (store.getState().session.user?.id !== userId) return
      dispatch(historySlice.actions.load({ ...data, readAt: Date.now() }))
      setError('')
    } catch (raw) {
      setError(explain(raw, 'error.network'))
    } finally {
      clearTimeout(slow)
      setIsLoading(false)
    }
  }, [dispatch, explain, t, userId])

  const startDelete = async (log: DoneLogInterface): Promise<boolean> => {
    setIsSaving(true)
    setError('')
    try {
      unwrap(await supaDeleteLog(log.id))
      const { history: h, plan } = store.getState()
      if (h.data) dispatch(historySlice.actions.patch({ logs: h.data.logs.filter((l) => l.id !== log.id), recent: h.data.recent.filter((r) => r.at !== log.completedAt) }))
      if (plan.data) dispatch(planSlice.actions.patch({ workouts: plan.data.workouts.map((w) => (w.id === log.assignmentId ? { ...w, status: 'scheduled' } : w)) }))
      return true
    } catch (raw) {
      setError(explain(raw, 'history.needsSignal'))
      return false
    } finally {
      setIsSaving(false)
    }
  }
  // Se corrige en las mismas pantallas de entrenar, con la copia de la rutina que hizo.
  const startEdit = async (log: DoneLogInterface): Promise<boolean> => {
    if (!userId) return false
    setIsSaving(true)
    setError('')
    try {
      const workout = log.assignmentId ? unwrap(await supaReadWorkout(log.assignmentId)) : null
      dispatch(trainingSlice.actions.begin(fromLog(log, workout, userId)))
      return true
    } catch (raw) {
      setError(explain(raw, 'history.needsSignal'))
      return false
    } finally {
      setIsSaving(false)
    }
  }
  const startMore = () => startRead((history?.logs.length ?? 0) + PAGE)
  return { history, isLoading, isSaving, error, startRead, startMore, startDelete, startEdit }
}
