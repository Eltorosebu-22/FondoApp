// INTERNO: lo llama pg_cron cada minuto si hay pendientes (notifications.wake_worker).
import { env, json, sameSecret, systemRpc } from '../_shared/clients.ts'
import { runDeliveries } from '../_shared/notify.ts'

Deno.serve(async (req) => {
  if (!(await sameSecret(req.headers.get('x-worker-secret') ?? '', env('NOTIFICATIONS_WORKER_SECRET')))) {
    return json(401, { error: 'unauthorized' })
  }
  try {
    return json(200, await runDeliveries(systemRpc('notifications'), {
      resendKey: env('RESEND_API_KEY'),
      mailFrom: env('MAIL_FROM'),
      appUrl: env('APP_URL'),
      expoToken: Deno.env.get('EXPO_ACCESS_TOKEN'),
    }))
  } catch (error) {
    console.error('worker', (error as Error).message)
    return json(500, { error: 'failed' })
  }
})
