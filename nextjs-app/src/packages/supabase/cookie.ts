import { combineChunks, stringFromBase64URL } from '@supabase/ssr'
import { SUPABASE_URL } from './env'

type Cookie = { name: string; value: string }
const KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`
const PREFIX = 'base64-'
const MARGIN = 30 // Segundos: que no venza a media carga. El navegador renueva desde 90 antes.

// Lee el token sin usar la librería, que al leerlo lo renovaría sola. Aquí todavía no se comprueba la firma.
export const cookieToken = async (cookies: Cookie[]): Promise<string | null> => {
  try {
    const raw = await combineChunks(KEY, (name) => cookies.find((c) => c.name === name)?.value)
    if (!raw) return null
    const token: unknown = JSON.parse(raw.startsWith(PREFIX) ? stringFromBase64URL(raw.slice(PREFIX.length)) : raw).access_token
    return typeof token === 'string' && token.split('.').length === 3 ? token : null
  } catch {
    return null
  }
}

export const isExpired = (token: string): boolean => {
  try {
    return JSON.parse(stringFromBase64URL(token.split('.')[1])).exp <= Date.now() / 1000 + MARGIN
  } catch {
    return false // No es un token: lo rechaza la comprobación de la firma.
  }
}

// Solo en el navegador.
export const browserCookies = (): Cookie[] => document.cookie.split('; ').map((pair) => {
  const at = pair.indexOf('=')
  return { name: pair.slice(0, at), value: decodeURIComponent(pair.slice(at + 1)) }
})
export const dropSessionCookies = () => browserCookies().filter(({ name }) => name === KEY || name.startsWith(`${KEY}.`)).forEach(({ name }) => { document.cookie = `${name}=; path=/; max-age=0` })
