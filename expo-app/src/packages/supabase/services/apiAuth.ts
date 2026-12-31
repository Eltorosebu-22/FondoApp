import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { run, type Result } from '@/packages/utils/result'
import { db } from '../client'

export const supaLogin = (email: string, password: string) => run(db.auth.signInWithPassword({ email, password }))
export const supaMfaLevel = () => run(db.auth.mfa.getAuthenticatorAssuranceLevel())
export const supaListFactors = () => run(db.auth.mfa.listFactors())
export const supaVerifyFactor = (factorId: string, code: string) => run(db.auth.mfa.challengeAndVerify({ factorId, code }))
export const supaLogout = async (): Promise<Result<true>> => {
  const { error } = await db.auth.signOut({ scope: 'local' })
  return error ? { data: null, error: { code: error.code ?? '', message: error.message } } : { data: true, error: null }
}
// false solo si la sesión de verdad ya no sirve. Sin señal no se puede renovar, y eso no es salir.
export const supaHasSession = async (): Promise<boolean> => {
  const { data, error } = await db.auth.getSession()
  return data.session !== null || (error !== null && isAuthRetryableFetchError(error))
}
export const supaOnSignedOut = (action: () => void) => {
  const { data } = db.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') action() })
  return () => data.subscription.unsubscribe()
}
export const supaKeepFresh = (isActive: boolean) => (isActive ? db.auth.startAutoRefresh() : db.auth.stopAutoRefresh())
