import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { bookingSlice } from '@/packages/store/slices/booking.slice'
import { planSlice } from '@/packages/store/slices/plan.slice'
import { store, useAppDispatch, useAppSelector } from '@/packages/store/store'
import { supaBook, supaCancel, supaChange, supaConfirm, supaReadAppointments, supaReadBooking } from '@/packages/supabase/services/apiAppointments'
import type { AppointmentInterface } from '@/packages/types/AppointmentInterface'
import { describeError } from '@/packages/utils/errors'
import { unwrap, type Result } from '@/packages/utils/result'

const SLOW_MS = 6_000
const NONE: AppointmentInterface[] = []

export const useAppointmentsStore = () => {
  const dispatch = useAppDispatch()
  const { t } = useTranslation()
  const appointments = useAppSelector((s) => s.plan.data?.appointments) ?? NONE
  const booking = useAppSelector((s) => s.booking.data)
  const userId = useAppSelector((s) => s.session.user?.id)
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [saveError, setSaveError] = useState('')

  const startRead = useCallback(async () => {
    if (!userId) return
    setIsLoading(true)
    const slow = setTimeout(() => { setError(t('error.network')); setIsLoading(false) }, SLOW_MS)
    try {
      const [next, rest] = await Promise.all([supaReadAppointments(userId), supaReadBooking(userId)])
      const data = { appointments: unwrap(next), booking: unwrap(rest) }
      if (store.getState().session.user?.id !== userId) return
      dispatch(planSlice.actions.patch({ appointments: data.appointments }))
      dispatch(bookingSlice.actions.load(data.booking))
      setError('')
    } catch (raw) {
      const found = describeError(raw)
      setError('text' in found ? found.text : t(`error.${found.key}`))
    } finally {
      clearTimeout(slow)
      setIsLoading(false)
    }
  }, [dispatch, t, userId])

  // Nada de esto se guarda para después: una cita vale solo si la base la aceptó.
  const start = async <T,>(action: () => Promise<Result<T>>): Promise<boolean> => {
    setIsSaving(true)
    setSaveError('')
    try {
      unwrap(await action())
      await startRead()
      return true
    } catch (raw) {
      const found = describeError(raw)
      setSaveError('text' in found ? found.text : t(found.key === 'network' ? 'appointments.offline' : found.key === 'forbidden' ? 'appointments.closed' : `error.${found.key}`))
      return false
    } finally {
      setIsSaving(false)
    }
  }
  const startConfirm = (id: string) => start(() => supaConfirm(id))
  const startCancel = (id: string) => start(() => supaCancel(id))
  const startBook = (id: string, typeId: string, startsAt: string) => start(() => supaBook(id, typeId, startsAt))
  // Con la hora que ya tenía, retira el cambio que pidió.
  const startMove = (id: string, startsAt: string) => start(() => supaChange(id, startsAt))
  return { appointments, booking, isLoading, isSaving, error, saveError, startRead, startConfirm, startCancel, startBook, startMove }
}
