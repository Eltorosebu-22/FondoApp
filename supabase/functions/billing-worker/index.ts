// INTERNO: lo llama pg_cron cada minuto si hay pendientes (billing.wake_worker).
import { env, json, stripeClient, systemRpc } from '../_shared/clients.ts'
import { publishPrices, runPending } from '../_shared/stripe-sync.ts'

const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
const sameSecret = async (a: string, b: string) => {
  const [x, y] = await Promise.all([digest(a), digest(b)])
  return x.reduce((diff, byte, i) => diff | (byte ^ y[i]), 0) === 0
}

Deno.serve(async (req) => {
  if (!(await sameSecret(req.headers.get('x-worker-secret') ?? '', env('BILLING_WORKER_SECRET')))) {
    return json(401, { error: 'unauthorized' })
  }
  try {
    const { task } = await req.json().catch(() => ({ task: null }))
    const stripe = stripeClient()
    const rpc = systemRpc()
    if (task === 'publish_prices') return json(200, { published: await publishPrices(stripe, rpc) })
    return json(200, await runPending(stripe, rpc))
  } catch (error) {
    console.error('worker', (error as Error).message)
    return json(500, { error: 'failed' })
  }
})
