import type { HomeInterface } from '@/packages/types/HomeInterface'
import { addDays, dayOf, instantOf } from '@/packages/utils/dates'
import { run, type Result } from '@/packages/utils/result'
import { programNotices } from '@/packages/utils/enrollment'
import type { Db } from '../client'
import { supaReadEnrollments } from './apiEnrollments'

export const supaReadHome = async (db: Db, userId: string, tenantId: string, timezone: string): Promise<Result<HomeInterface>> => {
  const today = dayOf(new Date(), timezone)
  const [profile, plan, workouts, appointments, sessions, enrollments] = await Promise.all([
    run(db.schema('identity').from('profiles').select('full_name').eq('user_id', userId).single()),
    run(db.schema('billing').from('entitlements').select('plan_code').eq('tenant_id', tenantId).maybeSingle()),
    run(db.schema('training').from('workouts').select('id').eq('tenant_id', tenantId).is('deleted_at', null).limit(1)),
    run(db.schema('scheduling').from('appointments').select('id').eq('tenant_id', tenantId).in('status', ['scheduled', 'confirmed'])
      .gte('starts_at', instantOf(today, 0, timezone).toISOString()).lt('starts_at', instantOf(addDays(today, 1), 0, timezone).toISOString())),
    run(db.schema('delivery').from('assignments').select('id, athlete_user_id, title, status').eq('tenant_id', tenantId).eq('scheduled_date', today).neq('status', 'cancelled')),
    supaReadEnrollments(db, tenantId, today),
  ])
  if (profile.error) return profile
  if (sessions.error) return sessions
  return {
    data: {
      name: profile.data.full_name,
      today,
      hasPlan: (plan.data?.plan_code ?? 'none') !== 'none',
      workouts: workouts.data?.length ?? 0,
      appointments: appointments.data?.length ?? 0,
      programs: programNotices(enrollments.data ?? [], today),
      sessions: sessions.data.map((s) => ({ id: s.id, athleteId: s.athlete_user_id, title: s.title, status: s.status as HomeInterface['sessions'][number]['status'] })),
    },
    error: null,
  }
}
