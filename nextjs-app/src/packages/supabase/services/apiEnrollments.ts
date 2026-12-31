import type { Json } from '@/packages/types/database'
import type { EnrollAs, EnrollmentInterface, FollowerInterface, MoveEnd, PausedInterface, PreviewInterface, ProgramPlanInterface } from '@/packages/types/EnrollmentInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

// Los que siguen vivos: en curso o por empezar.
export const supaReadEnrollments = async (db: Db, tenantId: string, today: string, only: { athleteId?: string; programId?: string } = {}): Promise<Result<EnrollmentInterface[]>> => {
  let query = db.schema('delivery').from('program_enrollments').select('id, athlete_user_id, program_id, title, phases, is_main, anchor_date, start_date, end_date, synced_at, gaps, is_end_fixed, paused_from, paused_until, paused_end_date, goal_name, goal_date')
    .eq('tenant_id', tenantId).eq('status', 'active').gte('end_date', today)
  if (only.athleteId) query = query.eq('athlete_user_id', only.athleteId)
  if (only.programId) query = query.eq('program_id', only.programId)
  const { data, error } = await run(query.order('is_main', { ascending: false }).order('end_date').limit(1000))
  if (error) return { data: null, error }
  return { data: data.map((e) => ({ id: e.id, athleteId: e.athlete_user_id, programId: e.program_id, title: e.title, phases: e.phases, isMain: e.is_main, anchor: e.anchor_date, start: e.start_date, end: e.paused_end_date ?? e.end_date, syncedAt: e.synced_at,
    gaps: e.gaps as unknown as EnrollmentInterface['gaps'], isEndFixed: e.is_end_fixed, pausedFrom: e.paused_from, pausedUntil: e.paused_until, goal: e.goal_name && e.goal_date ? { name: e.goal_name, date: e.goal_date } : null })), error: null }
}

export const supaReadProgramPlans = async (db: Db, tenantId: string): Promise<Result<ProgramPlanInterface[]>> => {
  const { data, error } = await run(db.schema('training').from('programs').select('id, title, objective, phases, program_days(week_no, weekday)')
    .eq('tenant_id', tenantId).is('deleted_at', null).is('program_days.removed_at', null).order('title').limit(100))
  if (error) return { data: null, error }
  return { data: data.map((p) => ({ id: p.id, title: p.title, goal: p.objective ?? '', phases: p.phases, offsets: p.program_days.map((d) => (d.week_no - 1) * 7 + d.weekday - 1) })).filter((p) => p.offsets.length), error: null }
}

export const supaReadFollowers = async (db: Db, tenantId: string, programId: string, today: string): Promise<Result<FollowerInterface[]>> => {
  const following = await supaReadEnrollments(db, tenantId, today, { programId })
  if (following.error) return following
  if (!following.data.length) return { data: [], error: null }
  const [people, program, adjusted] = await Promise.all([
    run(db.schema('identity').rpc('list_my_athletes')),
    run(db.schema('training').from('programs').select('updated_at').eq('id', programId).single()),
    run(db.schema('delivery').from('assignments').select('enrollment_id').in('enrollment_id', following.data.map((e) => e.id)).eq('is_adjusted', true).eq('status', 'scheduled').gte('scheduled_date', today)),
  ])
  if (people.error) return people
  if (program.error) return program
  if (adjusted.error) return adjusted
  return {
    data: following.data.flatMap((e) => {
      const person = people.data.find((p) => p.user_id === e.athleteId && p.status === 'active')
      return person ? [{ enrollmentId: e.id, name: person.full_name, adjusted: adjusted.data.filter((a) => a.enrollment_id === e.id).length, isStale: Date.parse(program.data.updated_at) > Date.parse(e.syncedAt), isPaused: !!e.pausedFrom && !e.pausedUntil }] : []
    }),
    error: null,
  }
}

export const supaPreviewProgram = async (db: Db, athletes: string[], dates: string[], start: string, end: string, replace: boolean): Promise<Result<PreviewInterface[]>> => {
  const { data, error } = await run(db.schema('delivery').rpc('preview_program', { p_athletes: athletes, p_dates: dates, p_start: start, p_end: end, p_replace: replace }))
  if (error) return { data: null, error }
  return { data: data.map((p) => ({ athleteId: p.athlete_user_id, busyDays: p.busy_days, crowded: p.crowded as unknown as PreviewInterface['crowded'], main: p.main_id ? { title: p.main_title, end: p.main_end } : null, addons: p.addons })), error: null }
}
export const supaAssignProgram = (db: Db, requestId: string, programId: string, athletes: { id: string; athleteId: string; as: EnrollAs }[], anchor: string, start: string) =>
  run(db.schema('delivery').rpc('assign_program', { p_request_id: requestId, p_program_id: programId, p_anchor: anchor, p_start: start, p_athletes: athletes.map((a) => ({ id: a.id, athlete_user_id: a.athleteId, as: a.as })) as unknown as Json }))
export const supaEndProgram = (db: Db, requestId: string, enrollmentId: string, from: string) =>
  run(db.schema('delivery').rpc('end_program', { p_request_id: requestId, p_enrollment_ids: [enrollmentId], p_from: from }))
export const supaUndoProgram = (db: Db, requestId: string) => run(db.schema('delivery').rpc('undo_program_change', { p_request_id: requestId }))
export const supaUpdateFollowers = (db: Db, programId: string, enrollmentIds: string[], from: string, replace: boolean) =>
  run(db.schema('delivery').rpc('update_followers', { p_program_id: programId, p_enrollment_ids: enrollmentIds, p_from: from, p_replace: replace }))
// Mover lo que falta. Todo o nada, y con el mismo requestId no se repite.
export const supaMoveProgram = (db: Db, requestId: string, ids: string[], from: string, days: number, end: MoveEnd, loose: boolean) =>
  run(db.schema('delivery').rpc('move_program', { p_request_id: requestId, p_enrollment_ids: ids, p_from: from, p_days: days, p_end: end, p_loose: loose }))
export const supaPauseProgram = (db: Db, requestId: string, ids: string[], from: string, until: string | null, end: MoveEnd, loose: boolean) =>
  run(db.schema('delivery').rpc('pause_program', { p_request_id: requestId, p_enrollment_ids: ids, p_from: from, p_until: until ?? undefined, p_end: end, p_loose: loose }))
export const supaResumeProgram = (db: Db, requestId: string, ids: string[], on: string, end: MoveEnd) =>
  run(db.schema('delivery').rpc('resume_program', { p_request_id: requestId, p_enrollment_ids: ids, p_on: on, p_end: end }))
export const supaSetGoal = (db: Db, ids: string[], goal: EnrollmentInterface['goal']) =>
  run(db.schema('delivery').rpc('set_program_goal', { p_enrollment_ids: ids, p_name: goal?.name ?? '', p_date: (goal?.date ?? null) as string }))
export const supaReadPaused = async (db: Db, from: string, to: string): Promise<Result<PausedInterface[]>> => {
  const { data, error } = await run(db.schema('delivery').rpc('list_paused_workouts', { p_from: from, p_to: to }))
  if (error) return { data: null, error }
  return { data: data.map((a) => ({ id: a.id, athleteId: a.athlete_user_id, enrollmentId: a.enrollment_id, title: a.title, date: a.scheduled_date })), error: null }
}
