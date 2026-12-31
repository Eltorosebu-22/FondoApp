export type FeeUnit = 'day' | 'week' | 'month' | 'year' | 'once' | 'class'
export type PaymentMethod = 'transfer' | 'cash' | 'other'
// Lo que un atleta le paga a su coach por fuera. Afondo solo lleva la cuenta (ADR-081).
export interface FeeInterface {
  amount: number // centavos
  unit: FeeUnit
  count: number
  dueOn: string | null // lo más viejo sin pagar
  dueDay: number | null
  credit: number // lo que ya dio de lo que vence en dueOn
  version: number
}
export interface FeeAthleteInterface { id: string; name: string; isFrozen: boolean; fee: FeeInterface | null }
export interface FeesInterface { today: string; athletes: FeeAthleteInterface[]; received: { total: number; count: number } }
export interface AthletePaymentInterface { id: string; amount: number; paidOn: string; method: PaymentMethod; isVoided: boolean }
export interface NewPaymentInterface { id: string; amount: number; paidOn: string; method: PaymentMethod; isComplete: boolean; nextDue: string | null }
