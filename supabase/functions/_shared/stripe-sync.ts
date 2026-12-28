// Lleva a la base cómo está algo en Stripe. No confía en el contenido de los avisos:
// siempre vuelve a preguntar, porque llegan en desorden y repetidos (ADR-052).
import type Stripe from 'npm:stripe@23.4.0'
import type { Rpc } from './clients.ts'

type Action = { action: 'none' | 'cancel' | 'apply_discount'; code?: string; percent_off?: number | null; amount_off_cents?: number | null }
type Discount = { code: string; percent_off?: number | null; amount_off_cents?: number | null }
type StripeEvent = { id: string; event_type: string; object_id: string }

export const HANDLED_EVENTS = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
  'charge.refunded',
  'charge.dispute.created',
  'charge.dispute.closed',
]

const idOf = (value: string | { id: string } | null | undefined) => (typeof value === 'string' ? value : value?.id ?? null)
const iso = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000).toISOString() : null)
const isStripeCode = (error: unknown, code: string) => (error as { code?: string })?.code === code

export async function ensureCoupon(stripe: Stripe, d: Discount): Promise<string> {
  const id = `ref_${d.code}`
  try {
    await stripe.coupons.create({
      id,
      name: d.code,
      duration: 'once',
      ...(d.percent_off ? { percent_off: d.percent_off } : { amount_off: d.amount_off_cents!, currency: 'mxn' }),
    })
  } catch (error) {
    if (!isStripeCode(error, 'resource_already_exists')) throw error
  }
  return id
}

export async function syncSubscription(stripe: Stripe, rpc: Rpc, id: string, depth = 0): Promise<void> {
  const fetchedAt = new Date().toISOString() // antes de preguntar: gana la lectura más nueva
  const sub = await stripe.subscriptions.retrieve(id, { expand: ['default_payment_method', 'schedule'] })
  const item = sub.items.data[0]
  const card = typeof sub.default_payment_method === 'object' ? sub.default_payment_method?.card : null
  const schedule = typeof sub.schedule === 'object' ? sub.schedule : null
  const next = schedule?.phases.find((phase) => phase.start_date * 1000 > Date.now())

  const result = await rpc<Action>('sync_subscription', {
    p_data: {
      subscription_id: sub.id,
      customer_id: idOf(sub.customer),
      consent_id: sub.metadata.consent_id ?? null,
      status: sub.status,
      price_id: item.price.id,
      next_price_id: next ? idOf(next.items[0].price as string | { id: string }) : null,
      trial_end: iso(sub.trial_end),
      current_period_end: iso(item.current_period_end),
      cancel_at_period_end: sub.cancel_at_period_end || sub.cancel_at !== null,
      card_fingerprint: card?.fingerprint ?? null,
      has_discount: sub.discounts.length > 0,
      fetched_at: fetchedAt,
    },
  })

  if (result.action === 'none') return
  if (depth >= 2) throw new Error(`La suscripción ${id} sigue pidiendo ${result.action}`)
  if (result.action === 'cancel') {
    await stripe.subscriptions.cancel(id, { prorate: false, invoice_now: false })
  } else {
    const coupon = await ensureCoupon(stripe, result as Discount)
    await stripe.subscriptions.update(id, { discounts: [{ coupon }] })
  }
  await syncSubscription(stripe, rpc, id, depth + 1)
}

const subscriptionOfInvoice = (invoice: Stripe.Invoice) => idOf(invoice.parent?.subscription_details?.subscription)

async function invoiceOfPayment(stripe: Stripe, paymentIntent: string | null): Promise<Stripe.Invoice | null> {
  if (!paymentIntent) return null
  const list = await stripe.invoicePayments.list({ payment: { type: 'payment_intent', payment_intent: paymentIntent }, limit: 1 })
  const invoice = idOf(list.data[0]?.invoice as string | { id: string } | undefined)
  return invoice ? await stripe.invoices.retrieve(invoice) : null
}

// Tarjeta nueva: se usa en la suscripción y, si había un cobro pendiente, se intenta de nuevo.
async function useNewCard(stripe: Stripe, session: Stripe.Checkout.Session): Promise<string | null> {
  const setup = await stripe.setupIntents.retrieve(idOf(session.setup_intent)!)
  const id = setup.metadata?.subscription_id
  const card = idOf(setup.payment_method)
  if (!id || !card) return null
  const sub = await stripe.subscriptions.retrieve(id)
  if (idOf(sub.customer) !== idOf(session.customer)) throw new Error('La tarjeta no es del mismo cliente')
  if (sub.status === 'canceled') return id
  await stripe.subscriptions.update(id, { default_payment_method: card })
  const invoice = idOf(sub.latest_invoice)
  if (sub.status === 'past_due' && invoice) {
    try {
      await stripe.invoices.pay(invoice, { payment_method: card })
    } catch (error) {
      // Otro rechazo no es un error nuestro: queda como cobro fallido y llega su aviso.
      if ((error as { type?: string }).type !== 'StripeCardError' && !isStripeCode(error, 'invoice_already_paid')) throw error
    }
  }
  return id
}

export async function processEvent(stripe: Stripe, rpc: Rpc, event: StripeEvent): Promise<void> {
  const { event_type: type, object_id: id } = event

  if (type.startsWith('customer.subscription.')) return await syncSubscription(stripe, rpc, id)

  if (type === 'checkout.session.completed') {
    const session = await stripe.checkout.sessions.retrieve(id)
    const sub = session.mode === 'setup' ? await useNewCard(stripe, session) : idOf(session.subscription)
    if (sub) await syncSubscription(stripe, rpc, sub)
    return
  }

  if (type === 'invoice.paid' || type === 'invoice.payment_failed') {
    const invoice = await stripe.invoices.retrieve(id)
    const sub = subscriptionOfInvoice(invoice)
    if (!sub) return
    await syncSubscription(stripe, rpc, sub)
    const paid = type === 'invoice.paid'
    await rpc('record_movement', {
      p_subscription_id: sub,
      p_kind: paid ? 'paid' : 'failed',
      p_external_key: paid ? `paid:${invoice.id}` : `failed:${invoice.id}:${invoice.attempt_count}`,
      p_invoice_id: invoice.id,
      p_amount_cents: paid ? invoice.amount_paid : invoice.amount_due,
      p_occurred_at: iso(paid ? invoice.status_transitions.paid_at : null) ?? new Date().toISOString(),
    })
    return
  }

  if (type === 'charge.refunded') {
    const charge = await stripe.charges.retrieve(id)
    const invoice = await invoiceOfPayment(stripe, idOf(charge.payment_intent))
    const sub = invoice && subscriptionOfInvoice(invoice)
    if (!sub) return
    await rpc('record_movement', {
      p_subscription_id: sub, p_kind: 'refunded', p_external_key: `refunded:${charge.id}:${charge.amount_refunded}`,
      p_invoice_id: invoice.id, p_amount_cents: charge.amount_refunded, p_occurred_at: new Date().toISOString(),
    })
    return
  }

  if (type.startsWith('charge.dispute.')) {
    const dispute = await stripe.disputes.retrieve(id)
    const invoice = await invoiceOfPayment(stripe, idOf(dispute.payment_intent))
    const sub = invoice && subscriptionOfInvoice(invoice)
    if (!sub) return
    await rpc('record_movement', {
      p_subscription_id: sub, p_kind: 'disputed', p_external_key: `disputed:${dispute.id}`,
      p_invoice_id: invoice.id, p_amount_cents: dispute.amount, p_occurred_at: iso(dispute.created),
    })
    if (dispute.status === 'won') await rpc('dispute_won', { p_subscription_id: sub })
    await syncSubscription(stripe, rpc, sub) // pide cancelar si sigue abierta
  }
}

// Procesa lo pendiente. Un aviso que falla se reintenta después y no detiene a los demás.
export async function runPending(stripe: Stripe, rpc: Rpc): Promise<{ done: number; failed: number }> {
  let done = 0
  let failed = 0
  const events = await rpc<StripeEvent[]>('claim_stripe_events', { p_limit: 10 })
  for (const event of events) {
    try {
      await processEvent(stripe, rpc, event)
      await rpc('finish_stripe_event', { p_id: event.id })
      done++
    } catch (error) {
      failed++
      await rpc('finish_stripe_event', { p_id: event.id, p_error: (error as Error).message })
    }
  }
  for (const id of await rpc<string[]>('subscriptions_to_check', { p_limit: 10 })) {
    try {
      await syncSubscription(stripe, rpc, id)
      done++
    } catch (error) {
      failed++
      console.error('revisión de suscripción', id, (error as Error).message)
    }
  }
  return { done, failed }
}

// Crea en Stripe los precios de billing.plans que falten.
export async function publishPrices(stripe: Stripe, rpc: Rpc): Promise<number> {
  type Row = { plan_code: string; plan_name: string; bill_interval: 'month' | 'year'; amount_cents: number }
  const rows = await rpc<Row[]>('prices_to_publish')
  for (const row of rows) {
    const product = `afondo_${row.plan_code}`
    try {
      await stripe.products.create({ id: product, name: `Afondo ${row.plan_name}` })
    } catch (error) {
      if (!isStripeCode(error, 'resource_already_exists')) throw error
    }
    const price = await stripe.prices.create(
      {
        product, currency: 'mxn', unit_amount: row.amount_cents, tax_behavior: 'inclusive',
        recurring: { interval: row.bill_interval }, lookup_key: `${row.plan_code}_${row.bill_interval}`, transfer_lookup_key: true,
      },
      { idempotencyKey: `price_${row.plan_code}_${row.bill_interval}_${row.amount_cents}` },
    )
    await rpc('save_plan_price', {
      p_stripe_price_id: price.id, p_plan_code: row.plan_code, p_interval: row.bill_interval, p_amount_cents: row.amount_cents,
    })
  }
  return rows.length
}
