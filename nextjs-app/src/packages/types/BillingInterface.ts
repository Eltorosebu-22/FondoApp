export type Interval = 'month' | 'year'
export interface PlanInterface { code: string; name: string; position: number; maxAthletes: number; maxWorkouts: number | null; prices: Partial<Record<Interval, number>> }
export interface SubscriptionInterface {
  id: string; plan: string; interval: Interval; status: string; trialEndsAt: string | null; periodEnd: string | null; isEnding: boolean; graceUntil: string | null
  nextPlan: string | null; nextInterval: Interval | null; isDisputed: boolean; rejectedReason: string | null
}
export interface BillingInterface {
  plans: PlanInterface[]; plan: { code: string; source: 'none' | 'courtesy' | 'trial' | 'subscription'; endsAt: string | null; maxAthletes: number }; subscription: SubscriptionInterface | null
  athletes: number; canTry: boolean; timezone: string
}
export interface QuoteInterface { plan_code: string; interval: Interval; trial_days: number; amount_cents: number; discount_cents: number; referral_code: string | null; first_charge_at: string }
export interface CardInterface { brand: string; last4: string }
export interface PaymentInterface {
  id: string; date: string; amount_cents: number; refunded_cents: number; status: 'paid' | 'refunded' | 'disputed' | 'failed' | 'pending' | 'void'
  plan: string | null; interval: Interval | null; is_change: boolean; card: CardInterface | null; url: string | null
}
// Se le preguntan a Stripe al abrir la pantalla; no se guardan (ADR-080).
export interface PaymentsInterface { card: CardInterface | null; payments: PaymentInterface[] }
// Lo que ve quien no tiene cuenta.
export interface PublicPriceInterface { code: string; name: string; max_athletes: number; price_month_cents: number; price_year_cents: number }
