import type { LogInterface, NewMax } from '@/packages/types/TrainingInterface'
import { run, type Result } from '@/packages/utils/result'
import { db } from '../client'

// Aparta la copia de la rutina: si el coach la cambia mientras se entrena, vale la que se empezó.
export const supaStartWorkout = (assignmentId: string, snapshotId: string) => run(db.schema('delivery').rpc('start_assignment', { p_assignment_id: assignmentId, p_snapshot_id: snapshotId }))
// Mandarlo dos veces no lo guarda dos veces: el id lo pone el teléfono.
export const supaSaveLog = async (log: LogInterface, version: number): Promise<Result<number>> => {
  // Sin una sesión vigente se mandaría como anónimo y parecería un rechazo.
  const { data } = await db.auth.getSession()
  if (!data.session) return { data: null, error: { code: 'network', message: '' } }
  return run(db.schema('delivery').rpc('save_workout_log', { p_log: JSON.parse(JSON.stringify(log)), p_expected_version: version }))
}
export const supaRecordMax = ({ id, exerciseId, grams }: NewMax) => run(db.schema('delivery').rpc('record_max', { p_id: id, p_exercise_id: exerciseId, p_load_g: grams }))
export const supaMinVersion = async (platform: string): Promise<Result<string | null>> => {
  const { data, error } = await run(db.rpc('get_app_version', { p_platform: platform }))
  return error ? { data: null, error } : { data: data[0]?.min_version ?? null, error: null }
}
