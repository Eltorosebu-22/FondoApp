import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaBecomeCoach, supaChangePassword, supaLogin, supaLogout, supaRefresh, supaResendSignup, supaSendRecovery, supaSignup } from '@/packages/supabase/services/apiAuth'
import { supaUpdateOrganization } from '@/packages/supabase/services/apiSession'
import { clearLocalDrafts } from '@/packages/utils/localDraft'
import { leaveApp } from '@/packages/utils/navigation'
import { unwrap, type AppError } from '@/packages/utils/result'

type AuthErrorKey = 'credentials' | 'unconfirmed' | 'rate' | 'weak' | 'same'
const KNOWN: Record<string, AuthErrorKey> = {
  invalid_credentials: 'credentials',
  email_not_confirmed: 'unconfirmed',
  over_request_rate_limit: 'rate',
  over_email_send_rate_limit: 'rate',
  weak_password: 'weak',
  same_password: 'same',
}
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

// Entrar, crear cuenta y recuperar contraseña. Fuera del panel no hay store: el estado es local.
export const useAuthStore = () => {
  const router = useRouter()
  const t = useTranslations('auth.errors')
  const common = useTranslations('common.error')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')

  const attempt = async (action: () => Promise<void>): Promise<boolean> => {
    setIsSaving(true)
    setError('')
    try {
      await action()
      return true
    } catch (raw) {
      const { code = '' } = raw as AppError
      setError(KNOWN[code] ? t(KNOWN[code]) : common(code === 'network' ? 'network' : 'generic'))
      return false
    } finally {
      setIsSaving(false)
    }
  }

  const startLogin = (email: string, password: string, next: string) => attempt(async () => {
    unwrap(await supaLogin(browserDb(), email, password))
    router.replace(next)
    router.refresh()
  })
  const startSignup = (name: string, email: string, password: string) => attempt(async () => { unwrap(await supaSignup(browserDb(), name, email, password)) })
  const startResend = (email: string) => attempt(async () => { unwrap(await supaResendSignup(browserDb(), email)) })
  const startRecovery = (email: string) => attempt(async () => { unwrap(await supaSendRecovery(browserDb(), email)) })
  const startChangePassword = (password: string) => attempt(async () => {
    unwrap(await supaChangePassword(browserDb(), password))
    router.replace('/inicio')
    router.refresh()
  })
  // El negocio lo crean los demás módulos en segundos: se intenta guardar el nombre hasta que exista.
  const startBecomeCoach = (brand: string, timezone: string) => attempt(async () => {
    const db = browserDb()
    unwrap(await supaBecomeCoach(db))
    for (let i = 0; ; i++) {
      const saved = await supaUpdateOrganization(db, brand, timezone)
      if (!saved.error) break
      if (saved.error.code !== 'P0002' || i >= 20) throw saved.error
      await pause(1500)
    }
    unwrap(await supaRefresh(db)) // el token nuevo ya dice que es coach
    router.replace('/inicio')
    router.refresh()
  })
  const startLogout = () => attempt(async () => {
    unwrap(await supaLogout(browserDb()))
    clearLocalDrafts()
    leaveApp()
  })
  return { isSaving, error, startLogin, startSignup, startResend, startRecovery, startChangePassword, startBecomeCoach, startLogout }
}
