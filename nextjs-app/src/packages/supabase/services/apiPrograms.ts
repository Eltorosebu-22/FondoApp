import type { Json } from '@/packages/types/database'
import type { ProgramChange, ProgramInterface, ProgramRowInterface } from '@/packages/types/ProgramInterface'
import type { BuilderInterface, DraftInterface } from '@/packages/types/WorkoutInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'
import { toChanges, toDraft, type Raw } from './apiWorkouts'

export const supaReadPrograms = async (db: Db, tenantId: string): Promise<Result<Omit<ProgramRowInterface, 'followers'>[]>> => {
  const { data, error } = await run(db.schema('training').from('programs').select('id, title, objective, phases, deleted_at').eq('tenant_id', tenantId).order('updated_at', { ascending: false }).limit(500))
  if (error) return { data: null, error }
  return { data: data.map((p) => ({ id: p.id, title: p.title, goal: p.objective ?? '', phases: p.phases, deleted: p.deleted_at !== null })), error: null }
}

// Sin el contenido de cada día: la tabla solo necesita nombre y duración.
export const supaReadProgram = async (db: Db, id: string): Promise<Result<ProgramInterface | null>> => {
  const { data, error } = await run(db.schema('training').from('programs')
    .select('id, title, objective, phases, version, program_days(id, week_no, weekday, position, source_workout_id, is_custom, removed_at, title:data->>title, minutes:data->est_duration_min)')
    .eq('id', id).is('deleted_at', null).is('program_days.removed_at', null).maybeSingle())
  if (error) return { data: null, error }
  if (!data) return { data: null, error: null } as Result<null>
  return {
    data: {
      id: data.id, title: data.title, goal: data.objective ?? '', phases: data.phases, version: data.version,
      days: [...data.program_days].sort((a, b) => a.position - b.position).map((d) => ({ id: d.id, week: d.week_no, weekday: d.weekday, title: d.title ?? '', minutes: d.minutes as number | null, workoutId: d.source_workout_id, isCustom: d.is_custom })),
    },
    error: null,
  }
}

// La copia de un día: se ajusta sin tocar la plantilla (ADR-077).
export const supaReadProgramDay = async (db: Db, tenantId: string, id: string): Promise<Result<BuilderInterface | null>> => {
  const { data, error } = await run(db.schema('training').from('program_days').select('id, week_no, weekday, version, data, programs(id, title, deleted_at)').eq('tenant_id', tenantId).eq('id', id).is('removed_at', null).maybeSingle())
  if (error) return { data: null, error }
  if (!data || data.programs.deleted_at) return { data: null, error: null } as Result<null>
  const saved = toDraft(data.data as unknown as Raw)
  return {
    data: { mode: 'program', id, token: String(data.version), saved, draft: saved, draftToken: null, draftAt: null, versions: [], athlete: null, program: { id: data.programs.id, title: data.programs.title, week: data.week_no, weekday: data.weekday } },
    error: null,
  }
}

export const supaCreateProgram = (db: Db, id: string, title: string, weeks: number) => run(db.schema('training').rpc('create_program', { p_program_id: id, p_title: title, p_weeks: weeks }))
export const supaCopyProgram = (db: Db, id: string, newId: string) => run(db.schema('training').rpc('copy_program', { p_program_id: id, p_new_id: newId }))
export const supaDeleteProgram = (db: Db, id: string, deleted: boolean) => run(db.schema('training').rpc('set_program_deleted', { p_program_id: id, p_deleted: deleted }))
export const supaChangeProgram = (db: Db, id: string, version: number, requestId: string, changes: ProgramChange[]) =>
  run(db.schema('training').rpc('apply_program_changes', { p_program_id: id, p_expected_version: version, p_request_id: requestId, p_changes: changes as unknown as Json }))
export const supaAdjustProgramDay = (db: Db, id: string, version: string, draft: DraftInterface) =>
  run(db.schema('training').rpc('adjust_program_day', { p_day_id: id, p_expected_version: Number(version), p_changes: toChanges(draft) }))
