import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState } from 'react-native'
import { enter, leave } from '@/packages/store/slices/session.slice'
import { store, useAppDispatch, useAppSelector } from '@/packages/store/store'
import { supaHasSession, supaKeepFresh, supaListFactors, supaLogin, supaLogout, supaMfaLevel, supaOnSignedOut, supaChangePassword, supaResendCode, supaSendRecovery, supaSignup, supaVerifyEmail, supaVerifyFactor } from '@/packages/supabase/services/apiAuth'
import type { UserInterface } from '@/packages/types/SessionInterface'
import { unwrap, type AppError } from '@/packages/utils/result'

const KNOWN: Record<string, string> = {
  invalid_credentials: 'credentials', email_not_confirmed: 'unconfirmed', over_request_rate_limit: 'rate', mfa_verification_failed: 'code', network: 'network',
  over_email_send_rate_limit: 'rate', otp_expired: 'emailCode', weak_password: 'weak', same_password: 'same', insufficient_aal: 'mfa',
}

export const useSessionStore = () => {
  const dispatch = useAppDispatch()
  const { t } = useTranslation()
  const user = useAppSelector((s) => s.session.user)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [needsEmail, setNeedsEmail] = useState(false)
  // Con verificación en dos pasos, no entra hasta poner su código (ADR-056).
  const [pending, setPending] = useState<{ user: UserInterface; factorId: string } | null>(null)

  const attempt = async (action: () => Promise<void>) => {
    setIsSaving(true)
    setError('')
    setNeedsEmail(false)
    try {
      await action()
      return true
    } catch (raw) {
      setNeedsEmail((raw as AppError).code === 'email_not_confirmed')
      setError(t(`login.errors.${KNOWN[(raw as AppError).code] ?? 'generic'}`))
      return false
    } finally {
      setIsSaving(false)
    }
  }
  const startLogin = (email: string, password: string) => attempt(async () => {
    const { user: found } = unwrap(await supaLogin(email, password))
    const entering = { id: found.id, email: found.email ?? email }
    const level = unwrap(await supaMfaLevel())
    if (level.nextLevel === 'aal2' && level.currentLevel !== 'aal2') {
      const factorId = unwrap(await supaListFactors()).totp[0]?.id
      if (factorId) return setPending({ user: entering, factorId })
    }
    dispatch(enter(entering))
  })
  const startCode = (code: string) => attempt(async () => {
    if (!pending) return
    unwrap(await supaVerifyFactor(pending.factorId, code))
    dispatch(enter(pending.user))
  })
  const startSignup = (name: string, email: string, password: string) => attempt(async () => { unwrap(await supaSignup(email, password, name)) })
  const startResend = (email: string) => attempt(async () => { unwrap(await supaResendCode(email)) })
  const startConfirm = (email: string, code: string) => attempt(async () => {
    const { user: found } = unwrap(await supaVerifyEmail(email, code, 'email'))
    if (found) dispatch(enter({ id: found.id, email: found.email ?? email }))
  })
  const startRecovery = (email: string) => attempt(async () => { unwrap(await supaSendRecovery(email)) })
  // El código sirve una vez: si solo falló la contraseña, no se vuelve a pedir.
  const [proven, setProven] = useState<UserInterface | null>(null)
  const startReset = (email: string, code: string, password: string) => attempt(async () => {
    let person = proven
    if (!person) {
      const { user: found } = unwrap(await supaVerifyEmail(email, code, 'recovery'))
      if (!found) return
      person = { id: found.id, email: found.email ?? email }
      setProven(person)
    }
    unwrap(await supaChangePassword(password))
    dispatch(enter(person))
  })
  // Aunque no haya señal, el teléfono se limpia.
  const startLogout = async () => {
    setIsSaving(true)
    dispatch(leave({ keep: false }))
    await supaLogout()
  }
  return { user, isSaving, error, needsCode: pending !== null, needsEmail, isProven: proven !== null, startLogin, startCode, startLogout, startSignup, startResend, startConfirm, startRecovery, startReset }
}

// Una sola vez, en la raíz: cuida la sesión mientras la app está abierta.
export const useSessionWatch = () => {
  const dispatch = useAppDispatch()
  const isIn = useAppSelector((s) => s.session.user !== null)
  useEffect(() => supaOnSignedOut(() => { if (store.getState().session.user) dispatch(leave({ keep: true })) }), [dispatch])
  useEffect(() => {
    if (!isIn) return
    const check = async (state: string) => {
      supaKeepFresh(state === 'active')
      if (state === 'active' && !(await supaHasSession())) dispatch(leave({ keep: true }))
    }
    check(AppState.currentState ?? 'active')
    const watch = AppState.addEventListener('change', check)
    return () => watch.remove()
  }, [isIn, dispatch])
}
