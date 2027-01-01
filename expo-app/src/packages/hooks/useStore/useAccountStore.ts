import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { planSlice } from '@/packages/store/slices/plan.slice'
import { queueSlice } from '@/packages/store/slices/queue.slice'
import { closing } from '@/packages/store/slices/session.slice'
import { store, useAppDispatch, useAppSelector } from '@/packages/store/store'
import { supaCloseAccount, supaLeaveCoach, supaReopenAccount, supaSetConsent, supaUpdateProfile, type ProfilePatch } from '@/packages/supabase/services/apiAccount'
import { supaChangePassword, supaCheckPassword } from '@/packages/supabase/services/apiAuth'
import { describeError } from '@/packages/utils/errors'
import { unwrap, type AppError } from '@/packages/utils/result'
import { newId } from '@/packages/utils/training'
import { usePlanStore } from './usePlanStore'

const { patch } = planSlice.actions
const PASSWORD: Record<string, string> = { weak_password: 'weak', same_password: 'same', insufficient_aal: 'mfa', invalid_credentials: 'current', over_request_rate_limit: 'rate' }

export const useAccountStore = () => {
  const dispatch = useAppDispatch()
  const { t } = useTranslation()
  const { user, closesAt } = useAppSelector((s) => s.session)
  const { startRead } = usePlanStore()
  const [isSaving, setIsSaving] = useState(false)
  const [isSaved, setIsSaved] = useState(false)
  const [error, setError] = useState('')

  const attempt = async (action: () => Promise<void>) => {
    setIsSaving(true)
    setIsSaved(false)
    setError('')
    try {
      await action()
      setIsSaved(true)
      return true
    } catch (raw) {
      const known = PASSWORD[(raw as AppError).code]
      const found = describeError(raw)
      setError(known ? t(`login.errors.${known}`) : 'text' in found ? found.text : t(found.key === 'network' ? 'account.needsSignal' : `error.${found.key}`))
      return false
    } finally {
      setIsSaving(false)
    }
  }
  const startProfile = (change: ProfilePatch) => attempt(async () => {
    unwrap(await supaUpdateProfile(change))
    const plan = store.getState().plan.data
    if (plan) dispatch(patch({ ...(change.name !== undefined && { name: change.name }), ...(change.whatsapp !== undefined && { whatsapp: change.whatsapp }), units: { ...plan.units, ...change.units } }))
  })
  const startConsent = (granted: boolean) => attempt(async () => {
    unwrap(await supaSetConsent({ id: newId(), granted }))
    if (user) dispatch(queueSlice.actions.forgetConsent(user.id))
    dispatch(patch({ consent: granted }))
  })
  const startPassword = (current: string, next: string) => attempt(async () => {
    unwrap(await supaCheckPassword(user?.email ?? '', current))
    unwrap(await supaChangePassword(next))
  })
  // Los demás módulos se enteran en segundos: se vuelve a leer hasta que ya no aparezca.
  const startLeave = (tenantId: string) => attempt(async () => {
    if (!user) return
    unwrap(await supaLeaveCoach(user.id, tenantId))
    for (let i = 0; i < 8; i++) {
      await new Promise((done) => setTimeout(done, 1500))
      await startRead()
      if (!store.getState().plan.data?.coaches.some((c) => c.tenantId === tenantId)) break
    }
  })
  const startClose = () => attempt(async () => {
    const until = unwrap(await supaCloseAccount())
    // Si vuelve, todo se lee de nuevo: ya no tiene coaches ni citas.
    dispatch(patch({ coaches: [], workouts: [], appointments: [], readAt: 0 }))
    dispatch(closing(until))
  })
  const startReopen = () => attempt(async () => {
    unwrap(await supaReopenAccount())
    dispatch(closing(null))
  })
  return { user, closesAt, isSaving, isSaved, error, startProfile, startConsent, startPassword, startLeave, startClose, startReopen }
}
