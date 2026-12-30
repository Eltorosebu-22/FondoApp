// PRIVADO: convierte el texto del coach en un borrador para el editor (ADR-042, 066 y 067).
// Usa solo la sesión del coach: la base decide si puede y descuenta el uso. No guarda ni registra el texto.
import Anthropic from '@anthropic-ai/sdk'
import { json, env, userClient } from '../_shared/clients.ts'
import { ask, AskError } from './ask.ts'
import { clean, convert } from './convert.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const STATUS: Record<string, number> = { '42501': 403, '22023': 400, '54000': 409, PT402: 402 }

Deno.serve(async (req) => {
  const cors = {
    'access-control-allow-origin': env('APP_URL'),
    'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info',
    vary: 'origin',
  }
  const fail = (status: number, error: string, message = '') => json(status, { error, message }, cors)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return fail(405, 'method_not_allowed')
  const authorization = req.headers.get('authorization')
  if (!authorization) return fail(401, 'unauthorized')

  try {
    const db = userClient(authorization)
    const { data: auth } = await db.auth.getUser(authorization.replace(/^Bearer /i, ''))
    if (!auth.user) return fail(401, 'unauthorized')
    const raw = await req.text()
    if (raw.length > 60_000) return fail(400, 'bad_request')
    let body: { text?: unknown; request_id?: unknown; weight_unit?: unknown } | null = null
    try { body = JSON.parse(raw) } catch { /* se rechaza abajo */ }
    const text = typeof body?.text === 'string' ? body.text.trim() : ''
    const requestId = typeof body?.request_id === 'string' ? body.request_id : ''
    if (!text || !UUID.test(requestId)) return fail(400, 'bad_request')
    const training = db.schema('training')

    // Se revisa antes de apartar: sin llave no hay a quién llamar.
    const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
    if (!apiKey) return fail(503, 'unavailable')

    const { data: turn, error: refused } = await training.rpc('reserve_ai_draft', { p_request_id: requestId, p_chars: [...text].length })
    if (refused) return fail(STATUS[refused.code] ?? 500, refused.code, STATUS[refused.code] ? refused.message : '')
    if (turn.status === 'delivered' && turn.draft) return json(200, { draft: turn.draft }, cors)
    if (turn.status !== 'reserved') return fail(409, turn.status === 'pending' ? 'pending' : 'expired')

    // Lo que ese coach puede usar: lo suyo y, si quiere, lo de Afondo.
    const mine = await training.from('coaches').select('tenant_id, use_afondo_library').eq('coach_user_id', auth.user.id).single()
    if (mine.error) return fail(500, 'failed')
    const scope = `tenant_id.eq.${mine.data.tenant_id}${mine.data.use_afondo_library ? ',tenant_id.is.null' : ''}`
    const [exercises, groups, muscles] = await Promise.all([
      training.from('exercises').select('id, name, group_code').is('archived_at', null).or(scope).order('tenant_id', { nullsFirst: false }).order('name').limit(3000),
      training.from('exercise_groups').select('code, name'),
      training.from('muscles').select('code, name'),
    ])
    if (exercises.error || groups.error || muscles.error) return fail(500, 'failed')

    const lists = { exercises: exercises.data, groups: groups.data, muscles: muscles.data }
    const { answer, input, output } = await ask(new Anthropic({ apiKey }), turn.model, turn.max_output_tokens, { text, ...lists })
    const draft = convert(answer, { ...lists, weightUnit: body?.weight_unit === 'lb' ? 'lb' : 'kg' })
    if (!draft) return fail(422, 'not_a_workout', [...clean(answer.reason)].slice(0, 200).join(''))

    // Primero se gasta el uso y después se muestra. Si ya venció, no se muestra.
    const { data: isDelivered, error } = await training.rpc('deliver_ai_draft', { p_request_id: requestId, p_input_tokens: input, p_output_tokens: output, p_draft: draft })
    if (error || !isDelivered) return fail(409, 'expired')
    return json(200, { draft }, cors)
  } catch (error) {
    if (error instanceof AskError) { console.error('ai', error.code); return fail(502, error.code) }
    if (error instanceof Anthropic.APIConnectionTimeoutError) { console.error('ai', 'timeout'); return fail(504, 'timeout') }
    // Solo el tipo: el mensaje podría traer texto del coach.
    if (error instanceof Anthropic.APIError) { console.error('ai', error.status ?? 'connection'); return fail(503, 'unavailable') }
    console.error('ai', (error as Error).name)
    return fail(500, 'failed')
  }
})
