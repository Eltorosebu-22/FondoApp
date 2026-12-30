import { createClient } from '@supabase/supabase-js'
import { toClaims, type Claims } from '@/packages/utils/claims'
import { SUPABASE_KEY, SUPABASE_URL } from './env'

// No guarda la sesión de nadie: siempre se le pasa el token. Nunca renueva; eso lo hace el navegador de cada persona (ADR-065).
const { auth } = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })

// Comprueba la firma y la vigencia con la llave pública de Supabase, que se guarda 10 minutos: casi nunca sale a la red.
export const verifiedClaims = async (token: string | null): Promise<Claims | null> => {
  if (!token) return null
  try {
    const { data } = await auth.getClaims(token)
    return data ? toClaims(data.claims) : null
  } catch {
    return null
  }
}

const MAX = 5000
const known = new Map<string, 'open' | 'code' | 'closed'>()

// ¿Le falta el código? Lo dice Supabase, no la cookie, que se puede editar. Una consulta por token (unos 15 min).
export const secondStep = async (token: string): Promise<'open' | 'code' | 'closed'> => {
  const key = token.slice(token.lastIndexOf('.') + 1)
  const saved = known.get(key)
  if (saved) return saved
  const { data, error } = await auth.mfa.getAuthenticatorAssuranceLevel(token)
  // Sesión cerrada desde otro dispositivo, o Supabase no contestó: sin respuesta no se abre, y no se recuerda.
  if (error && error.status !== 401 && error.status !== 403) return 'closed'
  const answer = error ? 'closed' : data.nextLevel === 'aal2' ? 'code' : 'open'
  if (known.size >= MAX) known.clear()
  known.set(key, answer)
  return answer
}
