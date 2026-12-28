import type { Json, Tables } from '@/packages/types/database'
import type { BuilderInterface, ContentInterface, DraftInterface, WorkoutInterface } from '@/packages/types/WorkoutInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

type Raw = Pick<Tables<{ schema: 'training' }, 'workouts'>, 'title' | 'objective' | 'discipline_code' | 'difficulty' | 'est_duration_min' | 'coach_notes' | 'content'>
export const toDraft = (raw: Raw): DraftInterface => ({
  title: raw.title, objective: raw.objective ?? '', discipline: raw.discipline_code, difficulty: raw.difficulty as DraftInterface['difficulty'],
  minutes: raw.est_duration_min, notes: raw.coach_notes ?? '', content: raw.content as unknown as ContentInterface,
})

export const supaReadWorkouts = async (db: Db, tenantId: string): Promise<Result<WorkoutInterface[]>> => {
  const { data, error } = await run(db.schema('training').from('workouts')
    .select('id, title, discipline_code, est_duration_min, visibility, exercise_ids, deleted_at, blocks:content->blocks').eq('tenant_id', tenantId).order('updated_at', { ascending: false }).limit(2000))
  if (error) return { data: null, error }
  return {
    data: data.map((w) => ({
      id: w.id, title: w.title, discipline: w.discipline_code, minutes: w.est_duration_min, visibility: w.visibility as WorkoutInterface['visibility'],
      exerciseIds: w.exercise_ids, deleted: w.deleted_at !== null,
      isEmpty: !(w.blocks as unknown as ContentInterface['blocks'] | null)?.some((b) => b.items.length),
    })),
    error: null,
  }
}

export const supaReadWorkout = async (db: Db, tenantId: string, id: string): Promise<Result<BuilderInterface | null>> => {
  const [workout, versions] = await Promise.all([
    run(db.schema('training').from('workouts').select('*').eq('tenant_id', tenantId).eq('id', id).is('deleted_at', null).maybeSingle()),
    run(db.schema('training').from('workout_versions').select('version, replaced_at, data').eq('workout_id', id).order('version', { ascending: false })),
  ])
  if (workout.error) return workout
  if (!workout.data) return { data: null, error: null } as Result<null>
  return {
    data: {
      mode: 'workout', id, token: String(workout.data.version), athlete: null, draft: toDraft(workout.data),
      versions: (versions.data ?? []).map((v) => ({ version: v.version, replacedAt: v.replaced_at, draft: toDraft(v.data as unknown as Raw) })),
    },
    error: null,
  }
}

// La copia de un atleta: se ajusta sin tocar la plantilla (ADR-047).
export const supaReadAssigned = async (db: Db, tenantId: string, id: string): Promise<Result<BuilderInterface | null>> => {
  const { data: row, error } = await run(db.schema('delivery').from('assignments').select('id, athlete_user_id, scheduled_date, snapshot_id, status').eq('tenant_id', tenantId).eq('id', id).maybeSingle())
  if (error) return { data: null, error }
  if (!row || row.status !== 'scheduled') return { data: null, error: null } as Result<null>
  const [copy, people] = await Promise.all([
    run(db.schema('delivery').from('snapshots').select('data').eq('id', row.snapshot_id).single()),
    run(db.schema('identity').rpc('list_my_athletes')),
  ])
  if (copy.error) return copy
  const person = people.data?.find((p) => p.user_id === row.athlete_user_id)
  if (person?.status !== 'active') return { data: null, error: null } as Result<null>
  return {
    data: { mode: 'assignment', id, token: row.snapshot_id, draft: toDraft(copy.data.data as unknown as Raw), versions: [], athlete: { id: row.athlete_user_id, name: person.full_name, date: row.scheduled_date } },
    error: null,
  }
}

export const supaCreateWorkout = (db: Db, id: string, title: string, discipline: string) =>
  run(db.schema('training').rpc('create_workout', { p_workout_id: id, p_title: title, p_discipline_code: discipline }))
export const supaCopyWorkout = (db: Db, id: string, newId: string) => run(db.schema('training').rpc('copy_workout', { p_workout_id: id, p_new_id: newId }))
export const supaDeleteWorkout = (db: Db, id: string, deleted: boolean) => run(db.schema('training').rpc('set_workout_deleted', { p_workout_id: id, p_deleted: deleted }))
export const supaShareWorkout = (db: Db, id: string, visibility: WorkoutInterface['visibility']) => run(db.schema('training').rpc('set_workout_visibility', { p_workout_id: id, p_visibility: visibility }))
export const supaSaveWorkout = (db: Db, id: string, version: number, draft: DraftInterface) =>
  run(db.schema('training').rpc('save_workout', {
    p_workout_id: id, p_expected_version: version, p_title: draft.title, p_objective: draft.objective, p_discipline_code: draft.discipline, p_difficulty: draft.difficulty,
    ...(draft.minutes ? { p_est_duration_min: draft.minutes } : {}), p_coach_notes: draft.notes, p_content: draft.content as unknown as Json,
  }))
export const supaAdjustAssignment = (db: Db, id: string, snapshotId: string, draft: DraftInterface) =>
  run(db.schema('delivery').rpc('adjust_assignment', {
    p_assignment_id: id, p_expected_snapshot_id: snapshotId,
    p_changes: { title: draft.title, objective: draft.objective.trim() || null, est_duration_min: draft.minutes, coach_notes: draft.notes.trim() || null, content: draft.content } as unknown as Json,
  }))
