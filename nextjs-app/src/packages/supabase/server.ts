import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { cache } from 'react'
import type { Database } from '@/packages/types/database'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { Claims } from '@/packages/utils/claims'
import { dayOf } from '@/packages/utils/dates'
import type { Db } from './client'
import { cookieToken } from './cookie'
import { SUPABASE_KEY, SUPABASE_URL } from './env'
import { verifiedClaims } from './verified'

// Solo para el enlace del correo, que sí crea una sesión y la guarda en la cookie.
export const emailLinkDb = async () => {
  const store = await cookies()
  return createServerClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    cookies: { getAll: () => store.getAll(), setAll: (list) => list.forEach(({ name, value, options }) => store.set(name, value, options)) },
  })
}

// Lee con el token de la persona: RLS aplica igual que desde el navegador. No renueva la sesión (ADR-065).
const signedIn = async (): Promise<{ db: Db; claims: Claims | null }> => {
  await connection() // La vigencia depende de la hora: solo al pedir la página.
  const token = await cookieToken((await cookies()).getAll())
  const db = createClient<Database>(SUPABASE_URL, SUPABASE_KEY, { accessToken: async () => token }) as unknown as Db
  return { db, claims: await verifiedClaims(token) }
}

// Quién pide la página, su negocio y sus unidades. Una vez por petición: el menú y la pantalla usan lo mismo.
export const panelContext = cache(async () => {
  const { db, claims } = await signedIn()
  if (!claims) redirect('/entrar')
  if (!claims.tenantId) redirect('/descarga')
  const [{ data: org }, { data: me }] = await Promise.all([
    db.schema('coaching').from('organizations').select('name, timezone').eq('id', claims.tenantId).maybeSingle(),
    db.schema('identity').from('profiles').select('full_name, weight_unit, distance_unit, week_start').eq('user_id', claims.userId).maybeSingle(),
  ])
  const timezone = org?.timezone ?? 'America/Mexico_City'
  const units: UnitsInterface = { weight: me?.weight_unit === 'lb' ? 'lb' : 'kg', distance: me?.distance_unit === 'mi' ? 'mi' : 'km', weekStart: me?.week_start === 'sunday' ? 'sunday' : 'monday' }
  return { db, userId: claims.userId, email: claims.email, isAdmin: claims.roles.includes('admin'), tenantId: claims.tenantId, name: me?.full_name ?? null, brand: org?.name ?? '', timezone, today: dayOf(new Date(), timezone), units }
})

export const adminContext = async () => {
  const { db, claims } = await signedIn()
  if (!claims?.roles.includes('admin')) redirect('/')
  return { db, isVerified: claims.aal === 'aal2', isCoach: claims.tenantId !== null }
}
