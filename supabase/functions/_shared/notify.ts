// Envía lo pendiente: correos por Resend y avisos al teléfono por Expo (ADR-055).
import type { Rpc } from './clients.ts'
import { type Charge, chargeEmail, type Reminder, reminderEmail } from './emails.ts'

type Delivery = {
  id: string
  template: 'push' | 'appointment_reminder' | 'charge_notice'
  payload: Record<string, unknown>
  email: string | null
  tokens: string[] | null
  expires_at: string
}
type Ticket = { status: 'ok' | 'error'; id?: string; message?: string; details?: { error?: string } }
export type Config = { resendKey: string; mailFrom: string; appUrl: string; expoToken?: string }

const EXPO = 'https://exp.host/--/api/v2/push'
const post = (url: string, body: unknown, headers: Record<string, string>) =>
  fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  })
const expoHeaders = (config: Config): Record<string, string> => (config.expoToken ? { authorization: `Bearer ${config.expoToken}` } : {})

const sendEmail = async (row: Delivery, rpc: Rpc, config: Config) => {
  if (!row.email) throw new Error('Sin correo confirmado')
  const isCharge = row.template === 'charge_notice'
  const mail = isCharge
    ? chargeEmail(row.payload as unknown as Charge, config.appUrl)
    : reminderEmail(row.payload as unknown as Reminder, config.appUrl)
  const res = await post(
    'https://api.resend.com/emails',
    { from: config.mailFrom, to: [row.email], ...mail, ...(isCharge && { tags: [{ name: 'charge_notice', value: row.id }] }) },
    { authorization: `Bearer ${config.resendKey}`, 'idempotency-key': row.id },
  )
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.id) throw new Error(`Resend ${res.status} ${body.name ?? ''}`)
  // Solo de los cobros se guarda qué se mandó.
  const sent = isCharge ? { email_to: row.email, subject: mail.subject, body: mail.text, provider_id: body.id } : null
  await rpc('finish_delivery', { p_id: row.id, p_sent: sent })
}

const sendPushes = async (rows: Delivery[], rpc: Rpc, config: Config) => {
  const messages = rows.flatMap((row) =>
    row.tokens!.map((to) => ({ to, ...row.payload, sound: 'default', expiration: Math.floor(Date.parse(row.expires_at) / 1000) })))
  const res = await post(`${EXPO}/send`, messages, expoHeaders(config))
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !Array.isArray(body.data)) throw new Error(`Expo ${res.status} ${body.errors?.[0]?.code ?? ''}`)

  let next = 0
  const dead: string[] = []
  for (const row of rows) {
    const results = row.tokens!.map((token) => ({ token, ticket: body.data[next++] as Ticket }))
    const ok = results.filter((r) => r.ticket?.status === 'ok')
    const gone = results.filter((r) => r.ticket?.details?.error === 'DeviceNotRegistered')
    dead.push(...gone.map((r) => r.token))
    // Con un teléfono que lo recibió basta: reintentar lo repetiría.
    const error = ok.length || gone.length === results.length ? null : results[0].ticket?.message ?? 'Expo no respondió'
    await rpc('finish_delivery', { p_id: row.id, p_error: error, p_tickets: ok.map((r) => ({ id: r.ticket.id, token: r.token })) })
  }
  if (dead.length) await rpc('finish_tickets', { p_checked: [], p_dead_tokens: dead })
}

const checkTickets = async (rpc: Rpc, config: Config) => {
  const ids = await rpc<string[]>('tickets_to_check')
  if (!ids.length) return
  const res = await post(`${EXPO}/getReceipts`, { ids }, expoHeaders(config))
  if (!res.ok) throw new Error(`Expo ${res.status}`)
  const { data } = (await res.json()) as { data: Record<string, Ticket> }
  await rpc('finish_tickets', { p_checked: ids, p_dead_tickets: ids.filter((id) => data[id]?.details?.error === 'DeviceNotRegistered') })
}

export const runDeliveries = async (rpc: Rpc, config: Config) => {
  const rows = await rpc<Delivery[]>('claim_deliveries', { p_limit: 40 })
  const fail = async (row: Delivery, error: unknown) => {
    console.error('delivery', row.id, (error as Error).message)
    await rpc('finish_delivery', { p_id: row.id, p_error: (error as Error).message })
  }

  // Uno por uno: Resend acepta hasta 10 por segundo.
  for (const row of rows.filter((r) => r.template !== 'push')) {
    await sendEmail(row, rpc, config).catch((error) => fail(row, error))
    await new Promise((done) => setTimeout(done, 120))
  }

  const pushes = rows.filter((r) => r.template === 'push')
  for (const row of pushes.filter((r) => !r.tokens?.length)) await fail(row, new Error('Sin teléfonos'))
  const ready = pushes.filter((r) => r.tokens?.length)
  // Máximo 5 teléfonos por persona: 20 avisos nunca pasan de los 100 mensajes que acepta Expo.
  for (let i = 0; i < ready.length; i += 20) {
    const group = ready.slice(i, i + 20)
    await sendPushes(group, rpc, config).catch(async (error) => {
      for (const row of group) await fail(row, error)
    })
  }
  await checkTickets(rpc, config).catch((error) => console.error('tickets', error.message))
  return { taken: rows.length }
}
