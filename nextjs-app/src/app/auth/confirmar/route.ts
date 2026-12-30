import { NextResponse, type NextRequest } from 'next/server'
import { emailLinkDb } from '@/packages/supabase/server'

const NEXT = ['/bienvenida', '/nueva-contrasena']
const TYPES = ['email', 'recovery'] as const

// PÚBLICO: a donde llegan los enlaces del correo. Solo redirige a rutas de esta lista.
export const GET = async (request: NextRequest) => {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get('code')
  const token = searchParams.get('token_hash')
  const type = TYPES.find((kind) => kind === searchParams.get('type'))
  const next = NEXT.find((path) => path === searchParams.get('ir')) ?? '/bienvenida'
  // Plantillas de supabase/templates: el enlace sirve en cualquier navegador.
  if (token && type) {
    const db = await emailLinkDb()
    const { error } = await db.auth.verifyOtp({ token_hash: token, type })
    if (!error) return NextResponse.redirect(new URL(type === 'recovery' ? '/nueva-contrasena' : next, origin))
  } else if (code) {
    const db = await emailLinkDb()
    const { error } = await db.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL(next, origin))
    // Abrió el enlace en otro navegador: su correo ya quedó confirmado, solo falta entrar.
    if (next === '/bienvenida') return NextResponse.redirect(new URL('/entrar?aviso=confirmado', origin))
  }
  return NextResponse.redirect(new URL('/entrar?aviso=enlace', origin))
}
