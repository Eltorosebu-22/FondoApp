// INTERNO: lo llama pg_cron cada minuto si hay pendientes (billing.wake_worker).
import { env, json, sameSecret, stripeClient, systemRpc } from '../_shared/clients.ts'
import { publishPrices, runPending } from '../_shared/stripe-sync.ts'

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
