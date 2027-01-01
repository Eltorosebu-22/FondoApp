import type { ContentInterface } from '@/packages/types/WorkoutInterface'
import { run, unwrap, type AppError, type Result } from '@/packages/utils/result'
import type { Db } from '../client'
import { supaReadCatalog } from './apiCatalog'

const PAGE = 500
// La API entrega un máximo de filas por consulta: se pide por páginas hasta terminar. Lanza si una falla.
const all = async <T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { code?: string; message?: string } | null }>): Promise<T[]> => {
  const rows: T[] = []
  for (let at = 0; ; at += PAGE) {
    const { data, error } = await page(at, at + PAGE - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if ((data?.length ?? 0) < PAGE) return rows
  }
}

const readAll = async (db: Db, tenantId: string, userId: string) => {
  const [training, delivery, coaching, billing] = [db.schema('training'), db.schema('delivery'), db.schema('coaching'), db.schema('billing')]
  const people = unwrap(await run(db.schema('identity').rpc('list_my_athletes')))
  const active = people.filter((p) => p.status === 'active').map((p) => p.user_id)
  const logColumns = 'id, athlete_user_id, title, completed_at, duration_s, rpe, notes, set_results(exercise_id, set_no, segment_no, reps, load_g, distance_m, duration_ms, calories, rir)'
  const [me, organization, profile, contact, certifications, terms, catalog, workouts, contents, assignments, logs, mine, appointments, subscriptions, movements, consents, payments, maxes, related] = await Promise.all([
    run(db.schema('identity').from('profiles').select('full_name, contact_whatsapp, city, country, timezone, created_at').eq('user_id', userId).single()).then(unwrap),
    run(coaching.from('organizations').select('name, timezone, created_at').eq('id', tenantId).single()).then(unwrap),
    run(coaching.from('coach_profiles').select('*').eq('tenant_id', tenantId).maybeSingle()).then(unwrap),
    run(coaching.from('coach_contacts').select('*').eq('tenant_id', tenantId).maybeSingle()).then(unwrap),
    run(coaching.from('certifications').select('name, issuer, year').eq('tenant_id', tenantId).order('created_at')).then(unwrap),
    run(db.schema('identity').from('terms_acceptances').select('terms_version, accepted_at').eq('user_id', userId).order('accepted_at')).then(unwrap),
    supaReadCatalog(db, tenantId).then(unwrap),
    all((a, b) => training.from('workouts').select('title, objective, discipline_code, est_duration_min, coach_notes, content').eq('tenant_id', tenantId).is('deleted_at', null).order('title').order('id').range(a, b)),
    all((a, b) => coaching.from('contents').select('title, kind, body, video_url, published_at').eq('tenant_id', tenantId).is('deleted_at', null).order('created_at').order('id').range(a, b)),
    active.length ? all((a, b) => delivery.from('assignments').select('athlete_user_id, title, scheduled_date, status').eq('tenant_id', tenantId).in('athlete_user_id', active).neq('status', 'cancelled').order('scheduled_date').order('id').range(a, b)) : [],
    active.length ? all((a, b) => delivery.from('workout_logs').select(logColumns).eq('tenant_id', tenantId).in('athlete_user_id', active).neq('athlete_user_id', userId).order('completed_at').order('id').range(a, b)) : [],
    all((a, b) => delivery.from('workout_logs').select(logColumns).eq('athlete_user_id', userId).order('completed_at').order('id').range(a, b)),
    all((a, b) => db.schema('scheduling').from('appointments').select('athlete_user_id, title, kind, starts_at, ends_at, location_name, status').eq('tenant_id', tenantId).order('starts_at').order('id').range(a, b)),
    run(billing.from('subscriptions').select('plan_code, bill_interval, status, created_at, current_period_end').eq('tenant_id', tenantId).order('created_at')).then(unwrap),
    all((a, b) => billing.from('subscription_ledger').select('kind, amount_cents, occurred_at').eq('tenant_id', tenantId).order('occurred_at').order('id').range(a, b)),
    all((a, b) => billing.from('consents').select('kind, plan_code, bill_interval, amount_cents, discount_cents, terms_version, accepted_at').eq('tenant_id', tenantId).order('accepted_at').order('id').range(a, b)),
    all((a, b) => db.schema('roster').from('athlete_payments').select('athlete_user_id, amount_cents, paid_on, method, voided_at').eq('tenant_id', tenantId).order('paid_on').order('id').range(a, b)),
    // De a uno por atleta activo, como los ve en su ficha. En tandas para no saturar.
    (async () => {
      const found: { athlete: string; name: string; grams: number; at: string }[] = []
      for (let i = 0; i < active.length; i += 5) {
        const batch = await Promise.all(active.slice(i, i + 5).map(async (id) => unwrap(await run(delivery.rpc('list_athlete_maxes', { p_athlete_user_id: id }))).map((m) => ({ athlete: id, name: m.exercise_name, grams: m.load_g, at: m.recorded_at }))))
        found.push(...batch.flat())
      }
      return found
    })(),
    all((a, b) => coaching.from('athlete_access').select('athlete_user_id').eq('tenant_id', tenantId).order('athlete_user_id').range(a, b)),
  ])
  return {
    userId, me, organization, profile, contact, certifications, terms, catalog, contents, assignments, logs: [...logs, ...mine], appointments, subscriptions, movements, consents, payments, maxes,
    // Al borrarse una cuenta también se borra su acceso; el de quien solo dejó de entrenar se conserva como terminado.
    erased: [...new Set(payments.map((p) => p.athlete_user_id))].filter((id) => !related.some((r) => r.athlete_user_id === id)),
    workouts: workouts.map((w) => ({ ...w, content: w.content as unknown as ContentInterface })),
    // De quien está congelado solo el nombre: es lo mismo que el coach ve en pantalla.
    people: people.map((p) => ({ id: p.user_id, name: p.full_name, isActive: p.status === 'active', whatsapp: p.status === 'active' ? p.contact_whatsapp : null })),
  }
}
export type ExportInterface = Awaited<ReturnType<typeof readAll>>

// Todo se lee con la sesión del coach: RLS decide qué sale.
export const supaReadExport = async (db: Db, tenantId: string, userId: string): Promise<Result<ExportInterface>> => {
  try {
    return { data: await readAll(db, tenantId, userId), error: null }
  } catch (error) {
    const { code = '', message = '' } = (error ?? {}) as Partial<AppError>
    return { data: null, error: { code: error instanceof TypeError ? 'network' : code, message } }
  }
}
