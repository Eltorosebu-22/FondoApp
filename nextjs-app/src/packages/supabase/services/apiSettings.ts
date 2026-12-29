import type { AccountInterface, ContactInterface, PreferencesInterface, SettingsInterface } from '@/packages/types/SettingsInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'
import { supaReadNoticeSettings } from './apiNotices'

export const supaReadSettings = async (db: Db, userId: string, tenantId: string, email: string): Promise<Result<SettingsInterface>> => {
  const [me, org, contact, notices, photo] = await Promise.all([
    run(db.schema('identity').from('profiles').select('full_name, city, weight_unit, distance_unit, week_start').eq('user_id', userId).single()),
    run(db.schema('coaching').from('organizations').select('name, timezone').eq('id', tenantId).single()),
    run(db.schema('coaching').from('coach_contacts').select('*').eq('tenant_id', tenantId).maybeSingle()),
    supaReadNoticeSettings(db, tenantId),
    run(db.schema('coaching').from('coach_profiles').select('photo_updated_at').eq('tenant_id', tenantId).maybeSingle()),
  ])
  if (me.error) return me
  if (org.error) return org
  if (contact.error) return contact
  if (notices.error) return notices
  const c = contact.data
  return {
    data: {
      account: { name: me.data.full_name, brand: org.data.name, email, city: me.data.city ?? '' },
      contact: { whatsapp: c?.contact_whatsapp ?? '', greeting: c?.whatsapp_greeting ?? '', replyHours: c?.reply_hours ?? '', email: c?.contact_email ?? '', visibility: (c?.contact_visibility ?? 'athletes') as ContactInterface['visibility'], bookingUrl: c?.booking_url ?? '', videoRoomUrl: c?.video_room_url ?? '' },
      preferences: { weight: me.data.weight_unit as 'kg', distance: me.data.distance_unit as 'km', weekStart: me.data.week_start as 'monday', timezone: org.data.timezone },
      notices: notices.data,
      photo: { tenantId, at: photo.data?.photo_updated_at ?? null },
    },
    error: null,
  }
}
export const supaSaveAccount = async (db: Db, a: AccountInterface) => {
  const saved = await run(db.schema('identity').rpc('update_my_profile', { p_full_name: a.name, p_city: a.city }))
  return saved.error ? { data: null, error: saved.error } : run(db.schema('coaching').rpc('update_my_organization', { p_name: a.brand }))
}
export const supaSaveContact = (db: Db, c: ContactInterface) =>
  run(db.schema('coaching').rpc('update_my_contact', {
    p_contact_whatsapp: c.whatsapp, p_whatsapp_greeting: c.greeting, p_reply_hours: c.replyHours, p_contact_email: c.email, p_contact_visibility: c.visibility, p_booking_url: c.bookingUrl, p_video_room_url: c.videoRoomUrl,
  }))
export const supaSavePreferences = async (db: Db, p: PreferencesInterface) => {
  const saved = await run(db.schema('identity').rpc('update_my_profile', { p_weight_unit: p.weight, p_distance_unit: p.distance, p_week_start: p.weekStart, p_timezone: p.timezone }))
  return saved.error ? { data: null, error: saved.error } : run(db.schema('coaching').rpc('update_my_organization', { p_timezone: p.timezone }))
}
