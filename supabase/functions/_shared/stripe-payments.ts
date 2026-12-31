// La tarjeta de hoy y los cobros de un cliente, leídos de Stripe en el momento (ADR-080).
// Nada de esto se guarda en la base. Cada cobro trae la tarjeta con la que se hizo.
import type Stripe from 'npm:stripe@23.4.0'

type Card = { brand: string; last4: string }
type Payment = {
  id: string; date: string; amount_cents: number; refunded_cents: number
  status: 'paid' | 'refunded' | 'disputed' | 'failed' | 'pending' | 'void'
  plan: string | null; interval: string | null; is_change: boolean; card: Card | null; url: string | null
}

const cardOf = (card: { brand: string | null; last4: string | null } | null | undefined): Card | null =>
  card?.brand && card.last4 ? { brand: card.brand, last4: card.last4 } : null
const methodCard = (method: string | Stripe.PaymentMethod | null | undefined) =>
  typeof method === 'object' ? cardOf(method?.card) : null

function statusOf(invoice: Stripe.Invoice, charge: Stripe.Charge | undefined): Payment['status'] {
  if (charge?.refunded) return 'refunded'
  if (charge?.disputed) return 'disputed'
  if (invoice.status === 'paid') return 'paid'
  if (invoice.status !== 'open') return 'void'
  return charge?.status === 'failed' ? 'failed' : 'pending'
}

export async function readPayments(stripe: Stripe, subscriptionId: string): Promise<{ card: Card | null; payments: Payment[] }> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ['default_payment_method', 'customer.invoice_settings.default_payment_method'],
  })
  const customer = sub.customer as Stripe.Customer | Stripe.DeletedCustomer
  const isOpen = ['trialing', 'active', 'past_due'].includes(sub.status)
  const fallback = customer.deleted ? null : customer.invoice_settings.default_payment_method

  const [invoices, charges, prices] = await Promise.all([
    stripe.invoices.list({ customer: customer.id, limit: 100, expand: ['data.payments'] }),
    stripe.charges.list({ customer: customer.id, limit: 100 }),
    stripe.prices.list({ limit: 100 }),
  ])
  const intervals = new Map(prices.data.map((price) => [price.id, price.recurring?.interval ?? null]))

  const payments = invoices.data.flatMap((invoice): Payment[] => {
    const amount = invoice.status === 'paid' ? invoice.amount_paid : invoice.amount_due
    if (invoice.status === 'draft' || amount <= 0) return []
    const intents = new Set(invoice.payments?.data.map(({ payment }) => typeof payment.payment_intent === 'string' ? payment.payment_intent : payment.payment_intent?.id))
    // Vienen del más nuevo al más viejo: el que pasó o, si ninguno, el último intento.
    const tries = charges.data.filter((c) => c.payment_intent && intents.has(typeof c.payment_intent === 'string' ? c.payment_intent : c.payment_intent.id))
    const charge = tries.find((c) => c.status === 'succeeded') ?? tries[0]
    // Al cambiar de plan hay un renglón que resta el anterior: el plan es el que suma.
    const line = invoice.lines.data.findLast((l) => l.amount > 0) ?? invoice.lines.data.at(-1)
    const price = line?.pricing?.price_details
    const priceId = typeof price?.price === 'string' ? price.price : price?.price?.id
    return [{
      id: invoice.id!,
      date: new Date((invoice.status_transitions.paid_at ?? invoice.created) * 1000).toISOString(),
      amount_cents: amount,
      refunded_cents: charge?.amount_refunded ?? 0,
      status: statusOf(invoice, charge),
      plan: price?.product.startsWith('afondo_') ? price.product.slice('afondo_'.length) : null,
      interval: (priceId && intervals.get(priceId)) || null,
      is_change: invoice.billing_reason === 'subscription_update',
      card: cardOf(charge?.payment_method_details?.card),
      url: charge?.receipt_url ?? null,
    }]
  })
  return { card: isOpen ? methodCard(sub.default_payment_method) ?? methodCard(fallback) : null, payments }
}
