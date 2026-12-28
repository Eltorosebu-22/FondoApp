// INTERNO: lo llama Stripe. Verifica la firma, guarda el aviso, responde 200 y procesa después.
import Stripe from 'npm:stripe@23.4.0'
import { env, json, stripeClient, systemRpc } from '../_shared/clients.ts'
import { HANDLED_EVENTS, runPending } from '../_shared/stripe-sync.ts'

const crypto = Stripe.createSubtleCryptoProvider()

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })
  const signature = req.headers.get('stripe-signature')
  if (!signature) return json(401, { error: 'invalid_signature' })

  const stripe = stripeClient()
  let event: Stripe.Event
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), signature, env('STRIPE_WEBHOOK_SECRET'), undefined, crypto)
  } catch {
    return json(401, { error: 'invalid_signature' })
  }
  if (!HANDLED_EVENTS.includes(event.type)) return json(200, { received: true })

  try {
    const rpc = systemRpc()
    await rpc('receive_stripe_event', { p_id: event.id, p_type: event.type, p_object_id: (event.data.object as { id: string }).id })
    // Si esto se corta, el cron lo retoma en menos de un minuto.
    EdgeRuntime.waitUntil(runPending(stripe, rpc).catch((error) => console.error('worker', error.message)))
    return json(200, { received: true })
  } catch (error) {
    console.error('webhook', (error as Error).message)
    return json(500, { error: 'not_saved' }) // Stripe lo vuelve a mandar
  }
})
