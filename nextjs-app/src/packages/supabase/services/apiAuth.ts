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
