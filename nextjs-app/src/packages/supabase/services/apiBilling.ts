import { TERMS_VERSION } from '@/packages/constants/legal'
import type { BillingInterface, Interval, QuoteInterface, ReceiptInterface } from '@/packages/types/BillingInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

export const supaReadBilling = async (db: Db, tenantId: string, timezone: string): Promise<Result<BillingInterface>> => {
  const b = db.schema('billing')
  const [plans, mine, subscriptions, athletes] = await Promise.all([
    run(b.from('plans').select('code, name, position, max_athletes, max_workouts, price_month_cents, price_year_cents').eq('is_active', true).neq('code', 'none').order('position')),
    run(b.from('entitlements').select('plan_code, source, ends_at, max_athletes').eq('tenant_id', tenantId).maybeSingle()),
    run(b.from('subscriptions').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(1).maybeSingle()),
    run(db.schema('roster').from('coaching_relationships').select('id').eq('tenant_id', tenantId).eq('status', 'active')),
  ])
  for (const part of [plans, mine, subscriptions, athletes]) if (part.error) return part
  // Igual que billing.quote_for: la prueba es para quien nunca ha tenido una suscripción.
  const s = subscriptions.data
  return {
    data: {
      plans: (plans.data ?? []).map((p) => ({
        code: p.code, name: p.name, position: p.position, maxAthletes: p.max_athletes, maxWorkouts: p.max_workouts,
        prices: { month: p.price_month_cents, year: p.price_year_cents },
      })),
      plan: { code: mine.data?.plan_code ?? 'none', source: (mine.data?.source ?? 'none') as BillingInterface['plan']['source'], endsAt: mine.data?.ends_at ?? null, maxAthletes: mine.data?.max_athletes ?? 0 },
      subscription: s && {
        id: s.stripe_subscription_id, plan: s.plan_code, interval: s.bill_interval as Interval, status: s.status, trialEndsAt: s.trial_ends_at, periodEnd: s.current_period_end, isEnding: s.cancel_at_period_end, graceUntil: s.grace_until,
        nextPlan: s.next_plan_code, nextInterval: s.next_bill_interval as Interval | null, isDisputed: s.disputed_at !== null && s.dispute_cleared_at === null, rejectedReason: s.rejected_reason,
      },
      athletes: athletes.data?.length ?? 0, canTry: !s, timezone,
    },
    error: null,
  }
}
export const supaReadLastSubscription = (db: Db, tenantId: string) => run(db.schema('billing').from('subscriptions').select('stripe_subscription_id').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(1).maybeSingle())

const orCode = <T extends object>(result: Result<unknown>): Result<T> => {
  if (result.error) return { data: null, error: result.error }
  const answer = result.data as T & { error?: string }
  return answer.error ? { data: null, error: { code: answer.error, message: '' } } : { data: answer, error: null }
}
export const supaQuote = async (db: Db, plan: string, interval: Interval, code: string) =>
  orCode<QuoteInterface>(await run(db.schema('billing').rpc('get_quote', { p_plan_code: plan, p_interval: interval, ...(code.trim() ? { p_code: code.trim() } : {}) })))

// Edge Function: es la única que habla con Stripe.
const callBilling = async <T extends object>(db: Db, body: Record<string, unknown>): Promise<Result<T>> => {
  try {
    const { data, error } = await db.functions.invoke('billing', { body })
    if (!error) return { data: data as T, error: null }
    const answer = (error as { context?: Response }).context
    const code = answer instanceof Response ? ((await answer.json().catch(() => null)) as { error?: string } | null)?.error : undefined
    return { data: null, error: { code: code ?? 'network', message: '' } }
  } catch {
    return { data: null, error: { code: 'network', message: '' } }
  }
}
const accepted = { terms_version: TERMS_VERSION, accepted: true }
export const supaCheckout = (db: Db, quote: QuoteInterface) => callBilling<{ client_secret: string }>(db, {
  action: 'checkout', plan: quote.plan_code, interval: quote.interval, code: quote.referral_code, expected_cents: quote.amount_cents - quote.discount_cents, ...accepted,
})
export const supaChangeCard = (db: Db) => callBilling<{ client_secret: string }>(db, { action: 'card' })
export const supaChangePlan = (db: Db, plan: string, interval: Interval) => callBilling<{ when: 'now' | 'period_end' }>(db, { action: 'change', plan, interval, ...accepted })
export const supaEndPlan = (db: Db, end: boolean) => callBilling<{ ok: true }>(db, { action: end ? 'cancel' : 'resume' })
export const supaReceipts = (db: Db) => callBilling<{ receipts: ReceiptInterface[] }>(db, { action: 'receipts' })
