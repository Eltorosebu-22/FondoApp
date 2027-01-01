import type { AssignmentInterface, ExerciseInterface, PlanInterface } from '@/packages/types/PlanInterface'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { ContentInterface } from '@/packages/types/WorkoutInterface'
import { run, type Result } from '@/packages/utils/result'
import { db } from '../client'
import { supaReadAppointments } from './apiAppointments'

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
  const [profile, coaches, workouts, maxes, notes, appointments, consents] = await Promise.all([
    run(db.schema('identity').from('profiles').select('full_name, contact_whatsapp, weight_unit, distance_unit, week_start, closes_at').eq('user_id', userId).single()),
    run(db.schema('identity').rpc('list_my_coaches')),
    run(delivery.from('assignments').select(WORKOUT_COLUMNS)
      .eq('athlete_user_id', userId).gte('scheduled_date', from).lte('scheduled_date', to).order('scheduled_date').order('created_at')),
    run(delivery.rpc('list_athlete_maxes')),
    run(delivery.from('technique_notes').select('id, tenant_id, exercise_id, body').eq('athlete_user_id', userId).is('ended_at', null)),
    supaReadAppointments(userId),
    run(delivery.from('sensitive_consents').select('granted').eq('athlete_user_id', userId).order('created_at', { ascending: false }).limit(1)),
  ])
  // Cerró su cuenta: lo demás contesta que no tiene permiso.
  if (profile.data?.closes_at) return { data: null, error: { code: 'closing', message: profile.data.closes_at } }
  for (const part of [profile, coaches, workouts, maxes, notes, appointments, consents]) if (part.error) return { data: null, error: part.error }
  const p = profile.data!
  return {
    data: {
      name: p.full_name, whatsapp: p.contact_whatsapp ?? '', consent: consents.data?.[0]?.granted ?? null,
      units: { weight: p.weight_unit, distance: p.distance_unit, weekStart: p.week_start } as UnitsInterface,
      coaches: (coaches.data ?? []).map((c) => ({ tenantId: c.tenant_id, name: c.full_name, isActive: c.status === 'active' })),
      workouts: (workouts.data ?? []).map(toAssignment),
      maxes: (maxes.data ?? []).map((m) => ({ exerciseId: m.exercise_id, baseId: m.base_exercise_id, grams: m.load_g, name: m.exercise_name, at: m.recorded_at, byAthlete: m.by_athlete, tenantId: m.tenant_id })),
      notes: (notes.data ?? []).map((n) => ({ id: n.id, tenantId: n.tenant_id, exerciseId: n.exercise_id, text: n.body })),
      appointments: appointments.data ?? [],
    },
    error: null,
  }
}
// Vacío si el coach no lo comparte. Los permisos los decide la base.
export const supaCoachContact = async (tenantId: string): Promise<Result<{ phone: string; hours: string }>> => {
  const { data, error } = await run(db.schema('coaching').rpc('get_coach_contact', { p_tenant_id: tenantId }))
  return error ? { data: null, error } : { data: { phone: data[0]?.contact_whatsapp ?? '', hours: data[0]?.reply_hours ?? '' }, error: null }
}
export const supaJoinCoach = (code: string) => run(db.schema('roster').rpc('join_with_invite_code', { p_code: code }))
