import { isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js'
import { browserCookies, cookieToken, isExpired } from '../cookie'
import { TERMS_VERSION } from '@/packages/constants/legal'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

const link = (next: string) => `${window.location.origin}/auth/confirmar?ir=${next}`

export const supaLogin = (db: Db, email: string, password: string) => run(db.auth.signInWithPassword({ email, password }))
export const supaSignup = (db: Db, name: string, email: string, password: string) =>
  run(db.auth.signUp({ email, password, options: { data: { full_name: name, terms_version: TERMS_VERSION }, emailRedirectTo: link('/bienvenida') } }))
export const supaResendSignup = async (db: Db, email: string): Promise<Result<true>> => {
  const { error } = await db.auth.resend({ type: 'signup', email, options: { emailRedirectTo: link('/bienvenida') } })
  return error ? { data: null, error: { code: error.code ?? '', message: error.message } } : { data: true, error: null }
}
export const supaSendRecovery = (db: Db, email: string) => run(db.auth.resetPasswordForEmail(email, { redirectTo: link('/nueva-contrasena') }))
export const supaChangePassword = (db: Db, password: string) => run(db.auth.updateUser({ password }))
export const supaRefresh = (db: Db) => run(db.auth.refreshSession())
// Leerla la renueva si ya venció.
export const supaFreshSession = (db: Db) => run(db.auth.getSession())
// true: ya hay sesión vigente. false: esa sesión ya no sirve. Error: sin red o Supabase no contestó, se puede reintentar.
export const supaRenew = async (db: Db): Promise<Result<boolean>> => {
  const before = await cookieToken(browserCookies())
  const isDown = (error: AuthError) => isAuthRetryableFetchError(error) || error.status === 429 || (error.status ?? 0) >= 500
  let { data: { session }, error } = await db.auth.getSession()
  // Con la hora de la computadora mal puesta, el navegador cree que sigue vigente: se pide a la fuerza.
  if (!error && session?.access_token === before) ({ data: { session }, error } = await db.auth.refreshSession())
  const now = await cookieToken(browserCookies())
  if (error && now && now !== before && !isExpired(now)) return { data: true, error: null } // Otra pestaña la renovó primero.
  return error && isDown(error) ? { data: null, error: { code: 'network', message: '' } } : { data: !error && session !== null, error: null }
}
export const supaBecomeCoach = (db: Db): Promise<Result<string>> => run(db.schema('identity').rpc('become_coach'))
export const supaLogout = async (db: Db): Promise<Result<true>> => {
  const { error } = await db.auth.signOut({ scope: 'local' })
  return error ? { data: null, error: { code: error.code ?? '', message: error.message } } : { data: true, error: null }
}

// Verificación en dos pasos (TOTP)
export const supaMfaLevel = (db: Db) => run(db.auth.mfa.getAuthenticatorAssuranceLevel())
export const supaListFactors = (db: Db) => run(db.auth.mfa.listFactors())
export const supaEnrollFactor = (db: Db) => run(db.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Afondo ${Date.now()}`, issuer: 'Afondo' }))
export const supaVerifyFactor = (db: Db, factorId: string, code: string) => run(db.auth.mfa.challengeAndVerify({ factorId, code }))
export const supaRemoveFactor = (db: Db, factorId: string) => run(db.auth.mfa.unenroll({ factorId }))
export const supaCloseOthers = async (db: Db): Promise<Result<true>> => {
  const { error } = await db.auth.signOut({ scope: 'others' })
  return error ? { data: null, error: { code: error.code ?? '', message: error.message } } : { data: true, error: null }
}
