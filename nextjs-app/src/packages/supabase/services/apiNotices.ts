import type { NoticeInterface } from '@/packages/types/NoticeInterface'
import type { Json } from '@/packages/types/database'
import type { NoticeSettingsInterface } from '@/packages/types/SettingsInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'

// Un admin puede leer los de otros: aquí solo los propios.
export const supaReadNotices = async (db: Db, userId: string): Promise<Result<NoticeInterface[]>> => {
  const { data, error } = await run(db.schema('notifications').from('notices').select('id, category, title, body, data, created_at, read_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(200))
  if (error) return { data: null, error }
  return { data: data.map((n) => ({ id: n.id, category: n.category as NoticeInterface['category'], title: n.title, body: n.body, at: n.created_at, isRead: n.read_at !== null })), error: null }
}
export const supaMarkRead = (db: Db, ids?: string[]) => run(db.schema('notifications').rpc('mark_notices_read', ids ? { p_ids: ids } : {}))

const COLUMNS = 'athlete_day_before, athlete_before, athlete_before_hours, athlete_workouts, coach_morning, coach_before, coach_before_hours, coach_bookings, coach_cancellations, coach_requests, coach_workout_done'
export const supaReadNoticeSettings = async (db: Db, tenantId: string): Promise<Result<NoticeSettingsInterface>> =>
  run(db.schema('notifications').from('coach_settings').select(COLUMNS).eq('tenant_id', tenantId).single())
export const supaSaveNoticeSettings = (db: Db, changes: Partial<NoticeSettingsInterface>) => run(db.schema('notifications').rpc('save_coach_settings', { p_changes: changes as Json }))
