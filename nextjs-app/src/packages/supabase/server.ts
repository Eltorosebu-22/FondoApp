import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { cache } from 'react'
import type { Database } from '@/packages/types/database'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import { dayOf } from '@/packages/utils/dates'
import { readClaims } from '@/packages/utils/claims'
import type { Db } from './client'
import { SUPABASE_KEY, SUPABASE_URL } from './env'

// Lee con el token de la persona: RLS aplica igual que desde el navegador.
export const serverDb = async (): Promise<Db> => {
  await connection() // Supabase revisa la hora para saber si el token venció: solo al pedir la página.
  const store = await cookies()
  return createServerClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options))
        } catch {
          // En componentes de servidor las cookies son de solo lectura; las renueva el proxy.
        }
      },
    },
  }) as unknown as Db
}

// Quién pide la página y la zona horaria de su negocio. Una vez por petición.
export const panelContext = cache(async () => {
  const db = await serverDb()
  const { data } = await db.auth.getSession()
  const claims = readClaims(data.session?.access_token)
  if (!claims) redirect('/entrar')
  if (!claims.tenantId) redirect('/descarga')
  const [{ data: org }, { data: me }] = await Promise.all([
    db.schema('coaching').from('organizations').select('timezone').eq('id', claims.tenantId).maybeSingle(),
    db.schema('identity').from('profiles').select('weight_unit, distance_unit, week_start').eq('user_id', claims.userId).maybeSingle(),
  ])
  const timezone = org?.timezone ?? 'America/Mexico_City'
  const units: UnitsInterface = { weight: me?.weight_unit === 'lb' ? 'lb' : 'kg', distance: me?.distance_unit === 'mi' ? 'mi' : 'km', weekStart: me?.week_start === 'sunday' ? 'sunday' : 'monday' }
  return { db, userId: claims.userId, email: claims.email, isAdmin: claims.roles.includes('admin'), tenantId: claims.tenantId, timezone, today: dayOf(new Date(), timezone), units }
})

export const adminContext = async () => {
  const db = await serverDb()
  const { data } = await db.auth.getSession()
  const claims = readClaims(data.session?.access_token)
  if (!claims?.roles.includes('admin')) redirect('/')
  return { db, isVerified: claims.aal === 'aal2', isCoach: claims.tenantId !== null }
}
