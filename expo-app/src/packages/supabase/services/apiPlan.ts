import type { AssignmentInterface, ExerciseInterface, PlanInterface } from '@/packages/types/PlanInterface'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { ContentInterface } from '@/packages/types/WorkoutInterface'
import { run, type Result } from '@/packages/utils/result'
import { db } from '../client'

type Snapshot = { coach_notes: string | null; content: ContentInterface; exercises: ExerciseInterface[] }

export const WORKOUT_COLUMNS = 'id, tenant_id, snapshot_id, title, discipline_code, est_duration_min, scheduled_date, status, created_at, snapshots(data)'
interface WorkoutRow { id: string; tenant_id: string; snapshot_id: string; title: string; discipline_code: string; est_duration_min: number | null; scheduled_date: string; status: string; snapshots: { data: unknown } }
export const toAssignment = (a: WorkoutRow): AssignmentInterface => {
  const copy = a.snapshots.data as Snapshot
  return {
    id: a.id, tenantId: a.tenant_id, snapshotId: a.snapshot_id, title: a.title, discipline: a.discipline_code, minutes: a.est_duration_min,
    date: a.scheduled_date, status: a.status as AssignmentInterface['status'], notes: copy.coach_notes ?? '', content: copy.content, exercises: copy.exercises,
  }
}

// Todo lo que necesita para entrenar estas fechas, en una lectura: así queda completo aunque después no haya señal.
// Se filtra por persona porque quien también es coach podría leer lo de sus atletas.
export const supaReadPlan = async (userId: string, from: string, to: string): Promise<Result<Omit<PlanInterface, 'readAt'>>> => {
  const delivery = db.schema('delivery')
  const [profile, coaches, workouts, maxes, notes, next] = await Promise.all([
    run(db.schema('identity').from('profiles').select('full_name, weight_unit, distance_unit, week_start').eq('user_id', userId).single()),
    run(db.schema('identity').rpc('list_my_coaches')),
    run(delivery.from('assignments').select(WORKOUT_COLUMNS)
      .eq('athlete_user_id', userId).gte('scheduled_date', from).lte('scheduled_date', to).order('scheduled_date').order('created_at')),
    run(delivery.rpc('list_athlete_maxes')),
    run(delivery.from('technique_notes').select('id, tenant_id, exercise_id, body').eq('athlete_user_id', userId).is('ended_at', null)),
    run(db.schema('scheduling').from('appointments').select('id, tenant_id, starts_at, ends_at, location_name')
      .eq('athlete_user_id', userId).in('status', ['scheduled', 'confirmed']).gt('ends_at', new Date().toISOString()).order('starts_at').limit(1).maybeSingle()),
  ])
  for (const part of [profile, coaches, workouts, maxes, notes, next]) if (part.error) return { data: null, error: part.error }
  const p = profile.data!
  return {
    data: {
      name: p.full_name,
      units: { weight: p.weight_unit, distance: p.distance_unit, weekStart: p.week_start } as UnitsInterface,
      coaches: (coaches.data ?? []).map((c) => ({ tenantId: c.tenant_id, name: c.full_name, isActive: c.status === 'active' })),
      workouts: (workouts.data ?? []).map(toAssignment),
      maxes: (maxes.data ?? []).map((m) => ({ exerciseId: m.exercise_id, baseId: m.base_exercise_id, grams: m.load_g, name: m.exercise_name, at: m.recorded_at, byAthlete: m.by_athlete, tenantId: m.tenant_id })),
      notes: (notes.data ?? []).map((n) => ({ id: n.id, tenantId: n.tenant_id, exerciseId: n.exercise_id, text: n.body })),
      next: next.data && {
        id: next.data.id, tenantId: next.data.tenant_id, startsAt: next.data.starts_at, place: next.data.location_name,
        minutes: Math.round((Date.parse(next.data.ends_at) - Date.parse(next.data.starts_at)) / 60_000),
      },
    },
    error: null,
  }
}
// Vacío si el coach no lo comparte. Los permisos los decide la base.
export const supaCoachContact = async (tenantId: string): Promise<Result<string | null>> => {
  const { data, error } = await run(db.schema('coaching').rpc('get_coach_contact', { p_tenant_id: tenantId }))
  return error ? { data: null, error } : { data: data[0]?.contact_whatsapp ?? null, error: null }
}
export const supaJoinCoach = (code: string) => run(db.schema('roster').rpc('join_with_invite_code', { p_code: code }))
