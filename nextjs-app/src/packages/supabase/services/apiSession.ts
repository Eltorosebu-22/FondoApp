import type { SessionInterface } from '@/packages/types/SessionInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

// Lo que necesita el menú: nombre, plan, lugares usados y si hay avisos sin leer.
export const supaReadSession = async (db: Db, userId: string, tenantId: string): Promise<Result<SessionInterface>> => {
  const [profile, org, plan, plans, seats, unread] = await Promise.all([
    run(db.schema('identity').from('profiles').select('full_name, weight_unit, distance_unit, week_start').eq('user_id', userId).single()),
    run(db.schema('coaching').from('organizations').select('name, timezone').eq('id', tenantId).maybeSingle()),
    run(db.schema('billing').from('entitlements').select('plan_code, max_athletes, ends_at, source').eq('tenant_id', tenantId).maybeSingle()),
    run(db.schema('billing').from('plans').select('code, name')),
    run(db.schema('roster').from('coaching_relationships').select('id').eq('tenant_id', tenantId).eq('status', 'active')),
    run(db.schema('notifications').from('notices').select('id').eq('user_id', userId).is('read_at', null).limit(1)),
  ])
  if (profile.error) return profile
  const code = plan.data?.plan_code ?? 'none'
  return {
    data: {
      userId,
      tenantId,
      name: profile.data.full_name,
      weightUnit: profile.data.weight_unit as SessionInterface['weightUnit'],
      distanceUnit: profile.data.distance_unit as SessionInterface['distanceUnit'],
      weekStart: profile.data.week_start as SessionInterface['weekStart'],
      brand: org.data?.name ?? '',
      timezone: org.data?.timezone ?? 'America/Mexico_City',
      plan: { code, name: plans.data?.find((p) => p.code === code)?.name ?? '', maxAthletes: plan.data?.max_athletes ?? 0 },
      athletes: seats.data?.length ?? 0,
      hasUnread: Boolean(unread.data?.length),
    },
    error: null,
  }
}

export const supaUpdateOrganization = (db: Db, name: string, timezone: string) =>
  run(db.schema('coaching').rpc('update_my_organization', { p_name: name, p_timezone: timezone }))
export const supaReadLimits = async (db: Db, tenantId: string): Promise<Result<{ hasPlan: boolean; maxWorkouts: number | null }>> => {
  const { data, error } = await run(db.schema('training').from('entitlements').select('plan_code, max_workouts').eq('tenant_id', tenantId).maybeSingle())
  if (error) return { data: null, error }
  return { data: { hasPlan: (data?.plan_code ?? 'none') !== 'none', maxWorkouts: data ? data.max_workouts : 0 }, error: null }
}
