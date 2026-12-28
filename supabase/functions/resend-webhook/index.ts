// INTERNO: lo llama Resend. Verifica la firma y anota si un correo de cobro llegó o rebotó.
// Repetirlo no cambia nada: la base solo guarda la primera vez, así que no hace falta bandeja.
import { env, json, sameSecret, systemRpc } from '../_shared/clients.ts'

const RESULTS: Record<string, string> = { 'email.delivered': 'delivered', 'email.bounced': 'bounced', 'email.suppressed': 'bounced' }
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

// Firma de Svix: HMAC-SHA256 de "id.fecha.cuerpo". Se rechaza lo de hace más de 5 minutos.
const isSigned = async (headers: Headers, body: string, secret: string) => {
  const id = headers.get('svix-id')
  const time = headers.get('svix-timestamp')
  if (!id || !time || !(Math.abs(Date.now() / 1000 - Number(time)) < 300)) return false
  const raw = Uint8Array.from(atob(secret.replace(/^whsec_/, '')), (c) => c.charCodeAt(0))
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${time}.${body}`))
  const expected = `v1,${btoa(String.fromCharCode(...new Uint8Array(mac)))}`
  const checks = await Promise.all((headers.get('svix-signature') ?? '').split(' ').map((s) => sameSecret(s, expected)))
  return checks.some(Boolean)
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })
  const body = await req.text()
  if (!(await isSigned(req.headers, body, env('RESEND_WEBHOOK_SECRET')))) return json(401, { error: 'invalid_signature' })
  try {
    const event = JSON.parse(body) as { type: string; created_at: string; data?: { tags?: Record<string, string> } }
    const result = RESULTS[event.type]
    const id = event.data?.tags?.charge_notice
    if (result && id && UUID.test(id)) {
      await systemRpc('notifications')('record_email_result', { p_id: id, p_result: result, p_at: event.created_at })
    }
    return json(200, { received: true })
  } catch (error) {
    console.error('webhook', (error as Error).message)
    return json(500, { error: 'not_saved' }) // Resend lo vuelve a mandar
  }
})
