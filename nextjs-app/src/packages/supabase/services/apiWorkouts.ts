import type { Json, Tables } from '@/packages/types/database'
import type { BuilderInterface, ContentInterface, DraftInterface, WorkoutInterface } from '@/packages/types/WorkoutInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

export type Raw = Pick<Tables<{ schema: 'training' }, 'workouts'>, 'title' | 'objective' | 'discipline_code' | 'difficulty' | 'est_duration_min' | 'coach_notes' | 'content'>
export const toDraft = (raw: Raw): DraftInterface => ({
  title: raw.title, objective: raw.objective ?? '', discipline: raw.discipline_code, difficulty: raw.difficulty as DraftInterface['difficulty'],
  minutes: raw.est_duration_min, notes: raw.coach_notes ?? '', content: raw.content as unknown as ContentInterface,
})

export const supaReadWorkouts = async (db: Db, tenantId: string): Promise<Result<WorkoutInterface[]>> => {
  const [{ data, error }, drafts] = await Promise.all([run(db.schema('training').from('workouts')
    .select('id, title, discipline_code, est_duration_min, visibility, exercise_ids, deleted_at, blocks:content->blocks').eq('tenant_id', tenantId).order('updated_at', { ascending: false }).limit(2000)),
    run(db.schema('training').from('workout_drafts').select('workout_id').eq('tenant_id', tenantId))])
  if (error) return { data: null, error }
  const pending = new Set(drafts.data?.map((d) => d.workout_id))
  return {
    data: data.map((w) => ({
      id: w.id, title: w.title, discipline: w.discipline_code, minutes: w.est_duration_min, visibility: w.visibility as WorkoutInterface['visibility'],
      exerciseIds: w.exercise_ids, deleted: w.deleted_at !== null, hasDraft: pending.has(w.id),
      isEmpty: !(w.blocks as unknown as ContentInterface['blocks'] | null)?.some((b) => b.items.length),
    })),
    error: null,
  }
}

export const supaReadWorkout = async (db: Db, tenantId: string, id: string): Promise<Result<BuilderInterface | null>> => {
  const [workout, versions, pending] = await Promise.all([
    run(db.schema('training').from('workouts').select('*').eq('tenant_id', tenantId).eq('id', id).is('deleted_at', null).maybeSingle()),
    run(db.schema('training').from('workout_versions').select('version, replaced_at, data').eq('workout_id', id).order('version', { ascending: false })),
    run(db.schema('training').from('workout_drafts').select('token, workout_version, updated_at, data').eq('workout_id', id).maybeSingle()),
  ])
  if (workout.error) return workout
  if (pending.error) return pending // Sin saber si hay borrador no se abre: se podría encimar.
  if (!workout.data) return { data: null, error: null } as Result<null>
  const saved = toDraft(workout.data)
  return {
    data: {
      mode: 'workout', id, token: String(workout.data.version), athlete: null, saved,
      draft: pending.data ? toDraft(pending.data.data as unknown as Raw) : saved, draftToken: pending.data?.token ?? null, draftAt: pending.data?.updated_at ?? null,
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
  const saved = toDraft(copy.data.data as unknown as Raw)
  const person = people.data?.find((p) => p.user_id === row.athlete_user_id)
  if (person?.status !== 'active') return { data: null, error: null } as Result<null>
  return {
    data: { mode: 'assignment', id, token: row.snapshot_id, saved, draft: saved, draftToken: null, draftAt: null, versions: [], athlete: { id: row.athlete_user_id, name: person.full_name, date: row.scheduled_date } },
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
// El borrador se guarda aparte de la rutina. Devuelve la clave nueva; con una vieja responde PT409.
export const supaSaveDraft = (db: Db, id: string, version: number, token: string | null, draft: DraftInterface) =>
  run(db.schema('training').rpc('save_workout_draft', {
    p_workout_id: id, p_workout_version: version, p_token: token as string, // null: todavía no había
    p_data: { title: draft.title, objective: draft.objective, discipline_code: draft.discipline, difficulty: draft.difficulty, est_duration_min: draft.minutes, coach_notes: draft.notes, content: draft.content } as unknown as Json,
  }))
export const supaFinishDraft = (db: Db, id: string, token: string) => run(db.schema('training').rpc('finish_workout_draft', { p_workout_id: id, p_token: token }))
export const supaDiscardDraft = (db: Db, id: string, token: string) => run(db.schema('training').rpc('discard_workout_draft', { p_workout_id: id, p_token: token }))
// Lo que se puede cambiar en una copia: la de un atleta o la de un día de un programa.
export const toChanges = (draft: DraftInterface) => ({ title: draft.title, objective: draft.objective.trim() || null, est_duration_min: draft.minutes, coach_notes: draft.notes.trim() || null, content: draft.content }) as unknown as Json
export const supaAdjustAssignment = (db: Db, id: string, snapshotId: string, draft: DraftInterface) =>
  run(db.schema('delivery').rpc('adjust_assignment', {
    p_assignment_id: id, p_expected_snapshot_id: snapshotId,
    p_changes: toChanges(draft),
  }))
