// PRIVADO: el coach maneja su suscripción. La base decide si puede (RPC y RLS con su token);
// aquí solo se habla con Stripe.
import type Stripe from 'npm:stripe@23.4.0'
import { env, json, stripeClient, systemRpc, userClient } from '../_shared/clients.ts'
import { ensureCoupon, syncSubscription } from '../_shared/stripe-sync.ts'

type Body = {
  action?: string; plan?: string; interval?: string; code?: string | null
  expected_cents?: number; terms_version?: string; accepted?: boolean
}
type Context = {
  tenant_id: string; stripe_customer_id: string | null; stripe_price_id: string; trial_days: number
  code: string | null; percent_off: number | null; amount_off_cents: number | null
}
type Change = { error?: string; when: 'now' | 'period_end'; ends_trial: boolean; plan_code: string; interval: string; stripe_subscription_id: string }

class HttpError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code) }
}
const STATUS: Record<string, number> = { '42501': 403, '22023': 400, P0002: 404 }
const idOf = (value: string | { id: string } | null) => (typeof value === 'string' ? value : value?.id ?? null)

Deno.serve(async (req) => {
  const cors = {
    'access-control-allow-origin': env('APP_URL'),
    'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info',
    vary: 'origin',
  }
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' }, cors)
  const authorization = req.headers.get('authorization')
  if (!authorization) return json(401, { error: 'unauthorized' }, cors)

  try {
    const body = (await req.json().catch(() => ({}))) as Body
    const db = userClient(authorization)
    const { data: auth } = await db.auth.getUser(authorization.replace(/^Bearer /i, ''))
    if (!auth.user) return json(401, { error: 'unauthorized' }, cors)
    const stripe = stripeClient()

    const asCoach = async <T extends { error?: string }>(name: string, args: Record<string, unknown>): Promise<T> => {
      const { data, error } = await db.schema('billing').rpc(name, args)
      if (error) throw new HttpError(STATUS[error.code] ?? 500, error.code)
      if (data.error) throw new HttpError(409, data.error)
      return data as T
    }
    // Su suscripción abierta. El token es del coach, así que RLS solo le muestra la suya.
    const mySubscription = async () => {
      const { data, error } = await db.schema('billing').from('subscriptions').select('stripe_subscription_id')
        .in('status', ['trialing', 'active', 'past_due']).is('rejected_reason', null).is('disputed_at', null)
        .eq('tenant_id', await myTenant()).maybeSingle()
      if (error) throw new HttpError(500, error.code)
      if (!data) throw new HttpError(409, 'no_subscription')
      return stripe.subscriptions.retrieve(data.stripe_subscription_id)
    }
    // Se filtra por su propia cuenta: un admin ve todas y no debe tocar la de otro.
    const myTenant = async () => {
      const { data } = await db.schema('billing').from('coaches').select('tenant_id').eq('coach_user_id', auth.user!.id).maybeSingle()
      if (!data) throw new HttpError(403, '42501')
      return data.tenant_id as string
    }
    const releaseSchedule = async (sub: Stripe.Subscription) => {
      const id = idOf(sub.schedule)
      if (id) await stripe.subscriptionSchedules.release(id)
    }

    switch (body.action) {
      case 'checkout': {
        const quote = await asCoach<{ error?: string; consent_id: string }>('prepare_checkout', {
          p_plan_code: body.plan ?? 'starter', p_interval: body.interval ?? 'month', p_code: body.code ?? null,
          p_expected_cents: body.expected_cents, p_terms_version: body.terms_version, p_accepted: body.accepted,
        })
        const rpc = systemRpc()
        const ctx = await rpc<Context>('get_checkout_context', { p_consent_id: quote.consent_id })
        let customer = ctx.stripe_customer_id
        if (!customer) {
          const created = await stripe.customers.create(
            { email: auth.user.email, preferred_locales: ['es-419'], metadata: { tenant_id: ctx.tenant_id } },
            { idempotencyKey: `customer_${ctx.tenant_id}` },
          )
          customer = await rpc<string>('attach_customer', { p_tenant_id: ctx.tenant_id, p_stripe_customer_id: created.id })
        }
        const session = await stripe.checkout.sessions.create({
          mode: 'subscription', ui_mode: 'embedded_page', redirect_on_completion: 'never', locale: 'es-419',
          customer, line_items: [{ price: ctx.stripe_price_id, quantity: 1 }],
          allowed_payment_method_types: ['card'], payment_method_collection: 'always',
          // En la prueba el descuento se pone después: aquí se gastaría en la factura de $0.
          ...(ctx.code && !ctx.trial_days ? { discounts: [{ coupon: await ensureCoupon(stripe, { ...ctx, code: ctx.code }) }] } : {}),
          subscription_data: {
            metadata: { consent_id: quote.consent_id },
            ...(ctx.trial_days ? { trial_period_days: ctx.trial_days } : {}),
          },
        }, { idempotencyKey: `checkout_${quote.consent_id}` })
        return json(200, { client_secret: session.client_secret }, cors)
      }

      case 'card': {
        const sub = await mySubscription()
        const session = await stripe.checkout.sessions.create({
          mode: 'setup', ui_mode: 'embedded_page', redirect_on_completion: 'never', locale: 'es-419',
          customer: idOf(sub.customer)!, allowed_payment_method_types: ['card'],
          setup_intent_data: { metadata: { subscription_id: sub.id } },
        })
        return json(200, { client_secret: session.client_secret }, cors)
      }

      case 'change': {
        const change = await asCoach<Change>('prepare_change', {
          p_plan_code: body.plan, p_interval: body.interval, p_terms_version: body.terms_version, p_accepted: body.accepted,
        })
        const rpc = systemRpc()
        const price = await rpc<string>('active_price_id', { p_plan_code: change.plan_code, p_interval: change.interval })
        const sub = await stripe.subscriptions.retrieve(change.stripe_subscription_id)
        await releaseSchedule(sub)
        if (change.when === 'now') {
          await stripe.subscriptions.update(sub.id, {
            items: [{ id: sub.items.data[0].id, price }],
            // Si el banco rechaza el cobro, Stripe responde error y el plan no cambia.
            payment_behavior: 'error_if_incomplete', proration_behavior: 'always_invoice',
            ...(change.ends_trial ? { trial_end: 'now' as const } : {}),
          })
          if (sub.cancel_at_period_end) await stripe.subscriptions.update(sub.id, { cancel_at_period_end: false })
        } else {
          if (sub.cancel_at_period_end) await stripe.subscriptions.update(sub.id, { cancel_at_period_end: false })
          const schedule = await stripe.subscriptionSchedules.create({ from_subscription: sub.id })
          const current = schedule.phases[0]
          await stripe.subscriptionSchedules.update(schedule.id, {
            end_behavior: 'release', proration_behavior: 'none',
            phases: [
              { items: [{ price: sub.items.data[0].price.id, quantity: 1 }], start_date: current.start_date, end_date: current.end_date },
              { items: [{ price, quantity: 1 }], duration: { interval: change.interval as 'month' | 'year', interval_count: 1 } },
            ],
          })
        }
        await syncSubscription(stripe, rpc, sub.id)
        return json(200, { when: change.when }, cors)
      }

      case 'cancel':
      case 'resume': {
        const sub = await mySubscription()
        await releaseSchedule(sub)
        await stripe.subscriptions.update(sub.id, { cancel_at_period_end: body.action === 'cancel' })
        await syncSubscription(stripe, systemRpc(), sub.id)
        return json(200, { ok: true }, cors)
      }

      case 'receipts': {
        const { data } = await db.schema('billing').from('subscriptions').select('stripe_subscription_id')
          .eq('tenant_id', await myTenant()).order('created_at', { ascending: false }).limit(1).maybeSingle()
        if (!data) return json(200, { receipts: [] }, cors)
        const sub = await stripe.subscriptions.retrieve(data.stripe_subscription_id)
        const invoices = await stripe.invoices.list({ customer: idOf(sub.customer)!, limit: 24 })
        return json(200, {
          receipts: invoices.data.filter((i) => i.total > 0 && i.status !== 'draft').map((i) => ({
            date: new Date(i.created * 1000).toISOString(), amount_cents: i.total, status: i.status, pdf: i.invoice_pdf,
          })),
        }, cors)
      }

      default:
        return json(400, { error: 'unknown_action' }, cors)
    }
  } catch (error) {
    if (error instanceof HttpError) return json(error.status, { error: error.code }, cors)
    const e = error as { type?: string; decline_code?: string; message?: string }
    if (e.type === 'StripeCardError') return json(402, { error: 'card_declined', reason: e.decline_code ?? null }, cors)
    console.error('billing', e.type, e.message)
    return json(500, { error: 'failed' }, cors)
  }
})
