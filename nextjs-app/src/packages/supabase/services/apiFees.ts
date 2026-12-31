import type { AthletePaymentInterface, FeeInterface, FeesInterface, FeeUnit, NewPaymentInterface, PaymentMethod } from '@/packages/types/FeesInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

export const PAYMENTS_SHOWN = 60
const PAGE = 1000 // tope de filas por consulta de la API

// Lo recibido en el mes, también de quien ya no entrena con el coach.
const readReceived = async (db: Db, tenantId: string, today: string): Promise<Result<FeesInterface['received']>> => {
  let total = 0
  let count = 0
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await run(db.schema('roster').from('athlete_payments').select('amount_cents').eq('tenant_id', tenantId).is('voided_at', null)
      .gte('paid_on', `${today.slice(0, 7)}-01`).lte('paid_on', today).order('id').range(from, from + PAGE - 1))
    if (error) return { data: null, error }
    total += data.reduce((sum, p) => sum + p.amount_cents, 0)
    count += data.length
    if (data.length < PAGE) return { data: { total, count }, error: null }
  }
}

export const supaReadFees = async (db: Db, tenantId: string, today: string): Promise<Result<FeesInterface>> => {
  const [people, fees, received] = await Promise.all([
    run(db.schema('identity').rpc('list_my_athletes')),
    run(db.schema('roster').from('athlete_fees').select('*').eq('tenant_id', tenantId)),
    readReceived(db, tenantId, today),
  ])
  if (people.error) return people
  if (fees.error) return fees
  if (received.error) return received
  const byAthlete = new Map(fees.data.map((f): [string, FeeInterface] => [f.athlete_user_id, {
    amount: f.amount_cents, unit: f.every_unit as FeeUnit, count: f.every_count, dueOn: f.due_on, dueDay: f.due_day, credit: f.credit_cents, version: f.version,
  }]))
  return {
    data: {
      today, received: received.data,
      athletes: people.data.filter((p) => p.status === 'active' || p.status === 'frozen')
        .map((p) => ({ id: p.user_id, name: p.full_name, isFrozen: p.status === 'frozen', fee: byAthlete.get(p.user_id) ?? null })),
    },
    error: null,
  }
}

export const supaReadPaymentsOf = async (db: Db, athleteId: string): Promise<Result<AthletePaymentInterface[]>> => {
  const { data, error } = await run(db.schema('roster').from('athlete_payments').select('id, amount_cents, paid_on, method, voided_at')
    .eq('athlete_user_id', athleteId).order('created_at', { ascending: false }).limit(PAYMENTS_SHOWN))
  if (error) return { data: null, error }
  return { data: data.map((p) => ({ id: p.id, amount: p.amount_cents, paidOn: p.paid_on, method: p.method as PaymentMethod, isVoided: p.voided_at !== null })), error: null }
}

type Nullable<T> = T & (null extends T ? unknown : null)
// Los tipos generados no saben que estos parámetros aceptan null.
const orNull = <T>(value: T | null) => value as Nullable<T>
export const supaSetFee = (db: Db, athleteId: string, fee: Pick<FeeInterface, 'amount' | 'unit' | 'count' | 'dueOn'>, version: number | null) =>
  run(db.schema('roster').rpc('set_athlete_fee', { p_athlete_user_id: athleteId, p_amount_cents: fee.amount, p_every_unit: fee.unit, p_every_count: fee.count, p_due_on: orNull(fee.dueOn), p_expected_version: orNull(version) }))
export const supaRemoveFee = (db: Db, athleteId: string) => run(db.schema('roster').rpc('remove_athlete_fee', { p_athlete_user_id: athleteId }))
export const supaRecordPayment = (db: Db, athleteId: string, p: NewPaymentInterface, version: number) =>
  run(db.schema('roster').rpc('record_athlete_payment', {
    p_id: p.id, p_athlete_user_id: athleteId, p_amount_cents: p.amount, p_paid_on: p.paidOn, p_method: p.method, p_expected_version: version,
    p_is_complete: p.isComplete, ...(p.nextDue ? { p_next_due: p.nextDue } : {}),
  }))
export const supaVoidPayment = (db: Db, id: string) => run(db.schema('roster').rpc('void_athlete_payment', { p_id: id }))
