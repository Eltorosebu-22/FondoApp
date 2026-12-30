import type { SessionInterface, UnitsInterface } from '@/packages/types/SessionInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

type Known = Pick<SessionInterface, 'userId' | 'tenantId' | 'name' | 'brand' | 'timezone'> & { units: UnitsInterface }
// Lo que le falta al menú: plan, lugares usados y si hay avisos sin leer. Lo demás ya lo leyó panelContext.
export const supaReadSession = async (db: Db, { units, ...known }: Known): Promise<SessionInterface> => {
  const [plan, seats, unread] = await Promise.all([
    run(db.schema('billing').from('entitlements').select('plan_code, max_athletes, plans(name)').eq('tenant_id', known.tenantId).maybeSingle()),
    run(db.schema('roster').from('coaching_relationships').select('id').eq('tenant_id', known.tenantId).eq('status', 'active')),
    run(db.schema('notifications').from('notices').select('id').eq('user_id', known.userId).is('read_at', null).limit(1)),
  ])
  return {
    ...known,
    weightUnit: units.weight,
    distanceUnit: units.distance,
    weekStart: units.weekStart,
    plan: { code: plan.data?.plan_code ?? 'none', name: plan.data?.plans?.name ?? '', maxAthletes: plan.data?.max_athletes ?? 0 },
    athletes: seats.data?.length ?? 0,
    hasUnread: Boolean(unread.data?.length),
  }
}

export const supaUpdateOrganization = (db: Db, name: string, timezone: string) =>
  run(db.schema('coaching').rpc('update_my_organization', { p_name: name, p_timezone: timezone }))
export const supaReadLimits = async (db: Db, tenantId: string): Promise<Result<{ hasPlan: boolean; maxWorkouts: number | null }>> => {
  const { data, error } = await run(db.schema('training').from('entitlements').select('plan_code, max_workouts').eq('tenant_id', tenantId).maybeSingle())
  if (error) return { data: null, error }
  return { data: { hasPlan: (data?.plan_code ?? 'none') !== 'none', maxWorkouts: data ? data.max_workouts : 0 }, error: null }
}
