import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { SUPABASE_KEY, SUPABASE_URL } from '@/packages/supabase/env'
import { readClaims } from '@/packages/utils/claims'

// Las lee cualquiera, con o sin cuenta.
const OPEN = ['/terminos', '/privacidad']
const PUBLIC = ['/entrar', '/crear-cuenta', '/olvide', '/auth/confirmar']
// Con dos pasos activados, nada se abre hasta poner el código.
const CODE = '/codigo'
const ANY_ACCOUNT = ['/descarga', '/bienvenida', '/nueva-contrasena']
const under = (path: string, list: string[]) => list.some((base) => path === base || path.startsWith(`${base}/`))

// Único punto que bloquea antes de pintar. El control real es RLS en la base.
export const proxy = async (request: NextRequest) => {
  let response = NextResponse.next({ request })
  const db = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })
  const { data } = await db.auth.getSession()
  const claims = readClaims(data.session?.access_token)

  const path = request.nextUrl.pathname
  const go = (to: string) => {
    const redirect = NextResponse.redirect(new URL(to, request.url))
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
    return redirect
  }

  if (path === '/auth/confirmar' || under(path, OPEN)) return response
  if (!claims) return path === '/' || under(path, PUBLIC) ? response : go(`/entrar?volver=${encodeURIComponent(path)}`)
  if (claims.aal === 'aal1') {
    const { data: level } = await db.auth.mfa.getAuthenticatorAssuranceLevel()
    if (level?.nextLevel === 'aal2') return path === CODE ? response : go(`${CODE}?volver=${encodeURIComponent(under(path, PUBLIC) ? '/' : path)}`)
  }
  const isAdmin = claims.roles.includes('admin')
  const home = claims.tenantId ? '/inicio' : isAdmin ? '/admin' : '/descarga'
  if (path === '/' || path === CODE || under(path, PUBLIC)) return go(home)
  if (under(path, ANY_ACCOUNT)) return response
  if (under(path, ['/admin'])) return isAdmin ? response : go(home)
  return claims.tenantId ? response : go(home)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|icon.svg|marca/|.*\\.(?:svg|png|jpg|jpeg|webp|avif|woff2?|ico)$).*)'],
}
