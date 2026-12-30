import { NextResponse, type NextRequest } from 'next/server'
import { cookieToken, isExpired } from '@/packages/supabase/cookie'
import { secondStep, verifiedClaims } from '@/packages/supabase/verified'
import { ownPath } from '@/packages/utils/navigation'

// Las lee cualquiera, con o sin cuenta.
const OPEN = ['/terminos', '/privacidad']
const PUBLIC = ['/entrar', '/crear-cuenta', '/olvide', '/auth/confirmar']
// Con dos pasos activados, nada se abre hasta poner el código.
const CODE = '/codigo'
// Con la sesión vencida, aquí el navegador la renueva y regresa. El servidor nunca la renueva (ADR-065).
const RENEW = '/renovar'
const ANY_ACCOUNT = ['/descarga', '/bienvenida', '/nueva-contrasena']
const under = (path: string, list: string[]) => list.some((base) => path === base || path.startsWith(`${base}/`))

// Único punto que bloquea antes de pintar. El control real es RLS en la base.
export const proxy = async (request: NextRequest) => {
  const response = NextResponse.next()
  const path = request.nextUrl.pathname
  const go = (to: string) => NextResponse.redirect(new URL(to, request.url))
  if (path === '/auth/confirmar' || under(path, OPEN)) return response

  const token = await cookieToken(request.cookies.getAll())
  if (token && isExpired(token)) {
    if (path === RENEW) return response
    const search = new URLSearchParams(request.nextUrl.search)
    search.delete('_rsc')
    return go(`${RENEW}?volver=${encodeURIComponent(search.size ? `${path}?${search}` : path)}`)
  }
  if (path === RENEW) return go(ownPath(request.nextUrl.searchParams.get('volver')))
  const signed = await verifiedClaims(token)
  const step = token && signed?.aal === 'aal1' ? await secondStep(token) : 'open'
  const claims = step === 'closed' ? null : signed

  if (!claims) return path === '/' || under(path, PUBLIC) ? response : go(`/entrar?volver=${encodeURIComponent(path)}`)
  if (step === 'code') return path === CODE ? response : go(`${CODE}?volver=${encodeURIComponent(under(path, PUBLIC) ? '/' : path)}`)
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
