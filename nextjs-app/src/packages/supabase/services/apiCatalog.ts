import type { Json } from '@/packages/types/database'
import type { BaseType, CatalogInterface, DisciplineInterface, FormatParameters } from '@/packages/types/WorkoutInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

// Tipos de rutina: los de Afondo y los del coach, con los que decidió ver.
export const supaReadDisciplines = async (db: Db, tenantId: string): Promise<Result<DisciplineInterface[]>> => {
  const t = db.schema('training')
  const [types, hidden] = await Promise.all([
    run(t.from('disciplines').select('code, name, tenant_id').order('position').order('name')),
    run(t.from('hidden_disciplines').select('discipline_code').eq('tenant_id', tenantId)),
  ])
  if (types.error) return types
  const off = new Set((hidden.data ?? []).map((h) => h.discipline_code))
  return { data: types.data.map((d) => ({ code: d.code, name: d.name, mine: d.tenant_id !== null, inUse: !off.has(d.code) })), error: null }
}
export const supaCreateDiscipline = (db: Db, name: string) => run(db.schema('training').rpc('create_discipline', { p_name: name }))
export const supaRenameDiscipline = (db: Db, code: string, name: string) => run(db.schema('training').rpc('rename_discipline', { p_code: code, p_name: name }))
export const supaUseDiscipline = (db: Db, code: string, use: boolean) => run(db.schema('training').rpc('set_discipline_in_use', { p_code: code, p_in_use: use }))

// Ejercicios y formatos que el coach puede usar: los de Afondo (si los quiere) y los suyos.
export const supaReadCatalog = async (db: Db, tenantId: string): Promise<Result<CatalogInterface>> => {
  const t = db.schema('training')
  const [coach, exercises, formats, hidden, groups, regions, muscles, disciplines] = await Promise.all([
    run(t.from('coaches').select('use_afondo_library').eq('tenant_id', tenantId).maybeSingle()),
    run(t.from('exercises').select('id, tenant_id, name, group_code, equipment, video_url, technique_notes, archived_at, exercise_muscles(muscle_code, role)')
      .or(`tenant_id.eq.${tenantId},tenant_id.is.null`).order('name').limit(3000)),
    run(t.from('workout_formats').select('id, tenant_id, name, base_type, category, parameters').is('archived_at', null).or(`tenant_id.eq.${tenantId},tenant_id.is.null`).order('position')),
    run(t.from('hidden_formats').select('format_id').eq('tenant_id', tenantId)),
    run(t.from('exercise_groups').select('code, name').order('position')),
    run(t.from('body_regions').select('code, name').order('position')),
    run(t.from('muscles').select('code, name, region_code').order('position')),
    supaReadDisciplines(db, tenantId),
  ])
  if (exercises.error) return exercises
  if (formats.error) return formats
  if (disciplines.error) return disciplines
  const zone = new Map((muscles.data ?? []).map((m) => [m.code, m.region_code]))
  const off = new Set((hidden.data ?? []).map((h) => h.format_id))
  return {
    data: {
      disciplines: disciplines.data,
      useAfondo: coach.data?.use_afondo_library ?? true,
      exercises: exercises.data.map((e) => ({
        id: e.id, name: e.name, group: e.group_code, mine: e.tenant_id !== null, archived: e.archived_at !== null, equipment: e.equipment,
        videoUrl: e.video_url, notes: e.technique_notes,
        muscles: e.exercise_muscles.map((m) => ({ code: m.muscle_code, region: zone.get(m.muscle_code) ?? '', role: m.role as 'primary' | 'secondary' })),
      })),
      formats: formats.data.map((f) => ({ id: f.id, name: f.name, baseType: f.base_type as BaseType, parameters: f.parameters as FormatParameters, mine: f.tenant_id !== null, category: f.category, inUse: !off.has(f.id) })),
      groups: groups.data ?? [],
      regions: regions.data ?? [],
      muscles: (muscles.data ?? []).map((m) => ({ code: m.code, name: m.name, region: m.region_code })),
    },
    error: null,
  }
}

export interface ExerciseForm { name: string; group: string; muscles: { code: string; role: 'primary' | 'secondary' }[]; equipment: string[]; videoUrl: string; notes: string }
const args = (form: ExerciseForm) => ({
  p_name: form.name, p_group_code: form.group, p_muscles: form.muscles as unknown as Json, p_equipment: form.equipment, p_video_url: form.videoUrl, p_technique_notes: form.notes,
})
export const supaCreateExercise = (db: Db, form: ExerciseForm) => run(db.schema('training').rpc('create_exercise', args(form)))
export const supaUpdateExercise = (db: Db, id: string, form: ExerciseForm) => run(db.schema('training').rpc('update_exercise', { p_exercise_id: id, ...args(form) }))
export const supaCopyExercise = (db: Db, id: string) => run(db.schema('training').rpc('copy_exercise', { p_exercise_id: id }))
export const supaArchiveExercise = (db: Db, id: string, archived: boolean) => run(db.schema('training').rpc('set_exercise_archived', { p_exercise_id: id, p_archived: archived }))
export const supaUseAfondo = (db: Db, use: boolean) => run(db.schema('training').rpc('set_use_afondo_library', { p_use: use }))
export const supaUseFormat = (db: Db, id: string, use: boolean) => run(db.schema('training').rpc('set_format_in_use', { p_format_id: id, p_in_use: use }))
export const supaCreateFormat = (db: Db, name: string, baseType: BaseType, parameters: FormatParameters) =>
  run(db.schema('training').rpc('create_format', { p_name: name, p_category: 'functional', p_base_type: baseType, p_parameters: parameters as Json }))
export const supaArchiveFormat = (db: Db, id: string) => run(db.schema('training').rpc('set_format_archived', { p_format_id: id, p_archived: true }))
