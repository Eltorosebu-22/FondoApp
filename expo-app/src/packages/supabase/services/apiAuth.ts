import { createClient, isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js'
import { TERMS_VERSION } from '@/packages/constants/legal'
import { run, type Result } from '@/packages/utils/result'
import { db } from '../client'

export const supaLogin = (email: string, password: string) => run(db.auth.signInWithPassword({ email, password }))
const done = ({ error }: { error: AuthError | null }): Result<true> => (error ? { data: null, error: { code: isAuthRetryableFetchError(error) ? 'network' : error.code ?? '', message: error.message } } : { data: true, error: null })
// El correo trae 6 números. Si ya tenía cuenta, Supabase contesta igual y no lo revela.
export const supaSignup = (email: string, password: string, name: string) => run(db.auth.signUp({ email, password, options: { data: { full_name: name, terms_version: TERMS_VERSION } } }))
export const supaVerifyEmail = (email: string, token: string, type: 'email' | 'recovery') => run(db.auth.verifyOtp({ email, token, type }))
export const supaResendCode = async (email: string) => done(await db.auth.resend({ type: 'signup', email }))
export const supaSendRecovery = async (email: string) => done(await db.auth.resetPasswordForEmail(email))
export const supaChangePassword = (password: string) => run(db.auth.updateUser({ password }))
// Supabase no revisa la contraseña actual al cambiarla. Se prueba con otro cliente, para no tocar la sesión abierta.
export const supaCheckPassword = async (email: string, password: string): Promise<Result<unknown>> => {
  const probe = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'probe' } })
  const result = await run(probe.auth.signInWithPassword({ email, password }))
  if (!result.error) await probe.auth.signOut({ scope: 'local' })
  return result
}
export const supaMfaLevel = () => run(db.auth.mfa.getAuthenticatorAssuranceLevel())
export const supaListFactors = () => run(db.auth.mfa.listFactors())
export const supaVerifyFactor = (factorId: string, code: string) => run(db.auth.mfa.challengeAndVerify({ factorId, code }))
export const supaLogout = async () => done(await db.auth.signOut({ scope: 'local' }))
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
