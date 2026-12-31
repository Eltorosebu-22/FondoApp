import type { TechniqueNoteInterface } from '@/packages/types/TechniqueInterface'
import { dayOf } from '@/packages/utils/dates'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

const COLUMNS = 'id, exercise_id, body, created_at, ended_at'
// Del más nuevo al más viejo. Los vigentes se piden aparte: ninguno debe faltar aunque haya muchos anteriores.
export const supaReadTechniqueNotes = async (db: Db, tenantId: string, athleteId: string, timezone: string): Promise<Result<TechniqueNoteInterface[]>> => {
  const mine = () => db.schema('delivery').from('technique_notes').select(COLUMNS).eq('tenant_id', tenantId).eq('athlete_user_id', athleteId).eq('shared', true).order('created_at', { ascending: false })
  const [current, past] = await Promise.all([run(mine().is('ended_at', null)), run(mine().not('ended_at', 'is', null).limit(200))])
  if (current.error) return current
  if (past.error) return past
  return { data: [...current.data, ...past.data].map((n) => ({ id: n.id, exerciseId: n.exercise_id, body: n.body, day: dayOf(n.created_at, timezone), isCurrent: n.ended_at === null })), error: null }
}
export const supaSaveTechniqueNote = (db: Db, note: { id: string; athleteId: string; exerciseId: string; body: string }) =>
  run(db.schema('delivery').rpc('save_technique_note', { p_id: note.id, p_athlete_user_id: note.athleteId, p_exercise_id: note.exerciseId, p_body: note.body }))
export const supaRemoveTechniqueNote = (db: Db, id: string) => run(db.schema('delivery').rpc('remove_technique_note', { p_id: id }))
