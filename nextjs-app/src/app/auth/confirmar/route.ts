import { NextResponse, type NextRequest } from 'next/server'
import { serverDb } from '@/packages/supabase/server'

const NEXT = ['/bienvenida', '/nueva-contrasena']

// PÚBLICO: a donde llegan los enlaces del correo. Solo redirige a rutas de esta lista.
export const GET = async (request: NextRequest) => {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get('code')
  const next = NEXT.find((path) => path === searchParams.get('ir')) ?? '/bienvenida'
  if (code) {
    const db = await serverDb()
    const { error } = await db.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL(next, origin))
    // Abrió el enlace en otro navegador: su correo ya quedó confirmado, solo falta entrar.
    if (next === '/bienvenida') return NextResponse.redirect(new URL('/entrar?aviso=confirmado', origin))
  }
  return NextResponse.redirect(new URL('/entrar?aviso=enlace', origin))
}
