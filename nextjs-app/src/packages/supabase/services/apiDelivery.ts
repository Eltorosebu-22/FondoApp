import type { AssignmentInterface, AthleteProfileInterface, LogInterface, MaxInterface } from '@/packages/types/AthleteDetailInterface'
import type { Json } from '@/packages/types/database'
import type { ContentInterface } from '@/packages/types/WorkoutInterface'
import type { LastTimeInterface } from '@/packages/types/LastResultsInterface'
import type { WeekWorkoutInterface } from '@/packages/types/WeekInterface'
import { addDays, dayOf } from '@/packages/utils/dates'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

export type CalendarChange =
  | { op: 'add'; id: string; athlete_user_id: string; workout_id: string; date: string }
  | { op: 'copy'; id: string; athlete_user_id: string; from_assignment_id: string; date: string }
  | { op: 'move'; id: string; date: string }
  | { op: 'cancel'; id: string }

export const supaReadAthlete = async (db: Db, tenantId: string, userId: string, today: string): Promise<Result<AthleteProfileInterface | null>> => {
  const [people, relation, next] = await Promise.all([
    run(db.schema('identity').rpc('list_my_athletes')),
    run(db.schema('roster').from('coaching_relationships').select('id, status, started_at').eq('tenant_id', tenantId).eq('athlete_user_id', userId).in('status', ['active', 'frozen']).maybeSingle()),
    run(db.schema('delivery').from('assignments').select('id').eq('tenant_id', tenantId).eq('athlete_user_id', userId).eq('status', 'scheduled').gte('scheduled_date', today)),
  ])
  if (people.error) return people
  if (relation.error) return relation
  const person = people.data.find((p) => p.user_id === userId)
  if (!person || !relation.data) return { data: null, error: null } as Result<null>
  return {
    data: { userId, relationshipId: relation.data.id, name: person.full_name, whatsapp: person.contact_whatsapp, status: relation.data.status as 'active' | 'frozen', since: relation.data.started_at, upcoming: next.data?.length ?? 0 },
    error: null,
  }
}

export const supaReadAssignments = async (db: Db, tenantId: string, from: string, to: string, athleteId?: string): Promise<Result<AssignmentInterface[]>> => {
  let query = db.schema('delivery').from('assignments').select('id, athlete_user_id, workout_id, title, scheduled_date, status, is_custom, est_duration_min, enrollment_id')
    .eq('tenant_id', tenantId).neq('status', 'cancelled').gte('scheduled_date', from).lte('scheduled_date', to)
  if (athleteId) query = query.eq('athlete_user_id', athleteId)
  const { data, error } = await run(query.order('scheduled_date').order('created_at').limit(3000))
  if (error) return { data: null, error }
  return {
    data: data.map((a) => ({ id: a.id, athleteId: a.athlete_user_id, workoutId: a.workout_id, title: a.title, date: a.scheduled_date, status: a.status as AssignmentInterface['status'], isCustom: a.is_custom, minutes: a.est_duration_min, enrollmentId: a.enrollment_id })),
    error: null,
  }
}
// Una semana con la copia de cada rutina. De semana en semana: las copias pesan.
export const supaReadWeek = async (db: Db, tenantId: string, athleteId: string, from: string): Promise<Result<WeekWorkoutInterface[]>> => {
  const { data, error } = await run(db.schema('delivery').from('assignments')
    .select('id, title, scheduled_date, status, is_custom, est_duration_min, snapshots(content:data->content, exercises:data->exercises)')
    .eq('tenant_id', tenantId).eq('athlete_user_id', athleteId).neq('status', 'cancelled')
    .gte('scheduled_date', from).lte('scheduled_date', addDays(from, 6)).order('scheduled_date').order('created_at'))
  if (error) return { data: null, error }
  return {
    data: data.map((a) => ({
      id: a.id, title: a.title, date: a.scheduled_date, status: a.status as AssignmentInterface['status'], isCustom: a.is_custom, minutes: a.est_duration_min,
      content: a.snapshots.content as unknown as ContentInterface, names: Object.fromEntries((a.snapshots.exercises as { id: string; name: string }[]).map((e) => [e.id, e.name])),
    })),
    error: null,
  }
}
export const supaApplyCalendar = (db: Db, changes: CalendarChange[]) => run(db.schema('delivery').rpc('apply_calendar_changes', { p_changes: changes as unknown as Json }))

export const supaReadLogs = async (db: Db, tenantId: string, athleteId: string, timezone: string, limit: number): Promise<Result<LogInterface[]>> => {
  const d = db.schema('delivery')
  const { data, error } = await run(d.from('workout_logs')
    .select('id, assignment_id, title, completed_at, duration_s, rpe, notes, felt, region_sets, items, items_total, scores, set_results(item_key, set_no, segment_no, exercise_id, reps, load_g, weight_mode, load_level, rir, distance_m, duration_ms, calories)')
    .eq('tenant_id', tenantId).eq('athlete_user_id', athleteId).order('completed_at', { ascending: false }).limit(limit))
  if (error) return { data: null, error }
  const assigned = data.map((l) => l.assignment_id).filter((id) => id !== null)
  const links = assigned.length ? await run(d.from('assignments').select('id, snapshot_id, workout_id').in('id', assigned)) : null
  const ids = [...new Set((links?.data ?? []).map((a) => a.snapshot_id))]
  const copies = ids.length ? await run(d.from('snapshots').select('id, content:data->content, exercises:data->exercises').in('id', ids)) : null
  const workoutOf = new Map((links?.data ?? []).map((a) => [a.id, a.workout_id]))
  const copyOf = new Map((links?.data ?? []).map((a) => [a.id, copies?.data?.find((c) => c.id === a.snapshot_id)]))
  return {
    data: data.map((l) => {
      const copy = l.assignment_id ? copyOf.get(l.assignment_id) : null
      return {
        id: l.id, workoutId: (l.assignment_id && workoutOf.get(l.assignment_id)) || null, title: l.title, day: dayOf(l.completed_at, timezone), minutes: Math.round(l.duration_s / 60), rpe: l.rpe, notes: l.notes,
        felt: l.felt as Record<string, number>, regionSets: l.region_sets as Record<string, number>, items: l.items as LogInterface['items'], itemsTotal: l.items_total,
        scores: l.scores as LogInterface['scores'], sets: [...l.set_results].sort((a, b) => a.set_no - b.set_no || a.segment_no - b.segment_no),
        asked: copy ? { content: copy.content as unknown as ContentInterface, names: Object.fromEntries((copy.exercises as { id: string; name: string }[]).map((e) => [e.id, e.name])) } : null,
      }
    }),
    error: null,
  }
}

export const supaReadMaxes = async (db: Db, athleteId: string, timezone: string): Promise<Result<MaxInterface[]>> => {
  const { data, error } = await run(db.schema('delivery').rpc('list_athlete_maxes', { p_athlete_user_id: athleteId }))
  if (error) return { data: null, error }
  return { data: data.map((m) => ({ id: m.id, exerciseId: m.exercise_id, name: m.exercise_name, grams: m.load_g, day: dayOf(m.recorded_at, timezone), byAthlete: m.by_athlete })), error: null }
}
// Hasta 3 veces por ejercicio, solo lo que hizo con este coach (ADR-076).
export const supaReadLastResults = async (db: Db, athleteId: string, exerciseIds: string[], timezone: string): Promise<Result<LastTimeInterface[]>> => {
  const { data, error } = await run(db.schema('delivery').rpc('get_last_results', { p_athlete_user_id: athleteId, p_exercise_ids: exerciseIds }))
  if (error) return { data: null, error }
  const times = data as unknown as { exercise_id: string; completed_at: string; sets: LastTimeInterface['sets'] }[]
  return { data: times.map((x) => ({ exerciseId: x.exercise_id, day: dayOf(x.completed_at, timezone), sets: x.sets })), error: null }
}
export const supaRecordMax = (db: Db, athleteId: string, exerciseId: string, grams: number) =>
  run(db.schema('delivery').rpc('record_max', { p_id: crypto.randomUUID(), p_exercise_id: exerciseId, p_load_g: grams, p_athlete_user_id: athleteId }))
