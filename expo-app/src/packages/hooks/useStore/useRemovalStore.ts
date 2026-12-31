import { useEffect } from 'react'
import { historySlice } from '@/packages/store/slices/history.slice'
import { planSlice } from '@/packages/store/slices/plan.slice'
import { removalSlice } from '@/packages/store/slices/removal.slice'
import { store, useAppDispatch, useAppSelector } from '@/packages/store/store'
import { supaDeleteLog } from '@/packages/supabase/services/apiHistory'
import type { DoneLogInterface } from '@/packages/types/HistoryInterface'
import { unwrap } from '@/packages/utils/result'

const UNDO_MS = 8_000
const { hold, settle } = removalSlice.actions

const startSend = async (log: DoneLogInterface) => {
  try {
    unwrap(await supaDeleteLog(log.id))
    const { history: h, plan } = store.getState()
    if (h.data) store.dispatch(historySlice.actions.patch({ logs: h.data.logs.filter((l) => l.id !== log.id), recent: h.data.recent.filter((r) => r.at !== log.completedAt) }))
    if (plan.data) store.dispatch(planSlice.actions.patch({ workouts: plan.data.workouts.map((w) => (w.id === log.assignmentId ? { ...w, status: 'scheduled' } : w)) }))
    store.dispatch(settle({ id: log.id }))
  } catch {
    // Vuelve a salir en su historial, con el aviso.
    store.dispatch(settle({ id: log.id, failed: log.title }))
  }
}

export const useRemovalStore = () => {
  const dispatch = useAppDispatch()
  const { log: removed, failed } = useAppSelector((s) => s.removal)
  const startRemove = (log: DoneLogInterface) => {
    const before = store.getState().removal.log
    if (before) startSend(before)
    dispatch(hold({ log, at: Date.now() }))
  }
  const startUndo = () => { if (removed) dispatch(settle({ id: removed.id })) }
  return { removed, failed, startRemove, startUndo }
}

// Una sola vez, en la raíz. Si cerró la app antes de tiempo, se borra al volver a abrirla.
export const useRemovalSender = () => {
  const log = useAppSelector((s) => s.removal.log)
  const at = useAppSelector((s) => s.removal.at)
  const isIn = useAppSelector((s) => s.session.user !== null)
  useEffect(() => {
    if (!log || !isIn) return
    const timer = setTimeout(() => startSend(log), Math.max(0, at + UNDO_MS - Date.now()))
    return () => clearTimeout(timer)
  }, [log, at, isIn])
}
