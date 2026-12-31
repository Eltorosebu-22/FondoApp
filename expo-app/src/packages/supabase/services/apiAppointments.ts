import type { AppointmentInterface, AppointmentStatus, AppointmentTypeInterface, BookingInterface, PlaceInterface, SlotInterface } from '@/packages/types/AppointmentInterface'
import { run, type Result } from '@/packages/utils/result'
import { db } from '../client'

const COLUMNS = 'id, tenant_id, type_id, title, kind, starts_at, ends_at, location_name, booked_by, status, expires_at, move_starts_at, move_location_name, move_expires_at'
interface Row {
  id: string; tenant_id: string; type_id: string | null; title: string; kind: string; starts_at: string; ends_at: string; location_name: string | null
  booked_by: string; status: string; expires_at: string | null; move_starts_at: string | null; move_location_name: string | null; move_expires_at: string | null
}
const scheduling = () => db.schema('scheduling')
const toAppointment = (a: Row): AppointmentInterface => ({
  id: a.id, tenantId: a.tenant_id, typeId: a.type_id, title: a.title, kind: a.kind as AppointmentInterface['kind'], startsAt: a.starts_at, endsAt: a.ends_at,
  minutes: Math.round((Date.parse(a.ends_at) - Date.parse(a.starts_at)) / 60_000), place: a.location_name, isMine: a.booked_by === 'athlete',
  status: a.status as AppointmentStatus, expiresAt: a.expires_at,
  move: a.move_starts_at && a.move_expires_at ? { startsAt: a.move_starts_at, place: a.move_location_name, expiresAt: a.move_expires_at } : null,
})

// Todo filtra por persona: quien también es coach podría leer lo de sus atletas.
// Incluye las que no quedaron, menos las que canceló la misma persona: así se entera si su coach canceló.
export const supaReadAppointments = async (userId: string): Promise<Result<AppointmentInterface[]>> => {
  const { data, error } = await run(scheduling().from('appointments').select(COLUMNS).eq('athlete_user_id', userId).gt('ends_at', new Date().toISOString())
    .or('cancelled_by.is.null,cancelled_by.neq.athlete').order('starts_at').limit(100))
  return error ? { data: null, error } : { data: data.map(toAppointment), error: null }
}
export const supaReadBooking = async (userId: string): Promise<Result<BookingInterface>> => {
  const [past, access, types] = await Promise.all([
    run(scheduling().from('appointments').select(COLUMNS).eq('athlete_user_id', userId).in('status', ['scheduled', 'confirmed']).lte('ends_at', new Date().toISOString()).order('starts_at', { ascending: false }).limit(10)),
    run(scheduling().from('athlete_access').select('tenant_id, can_book, can_move').eq('athlete_user_id', userId).eq('status', 'active')),
    run(scheduling().from('appointment_types').select('id, tenant_id, name, duration_min, kind, change_limit_hours, max_per_athlete, limit_period').is('deleted_at', null).order('created_at')),
  ])
  for (const part of [past, access, types]) if (part.error) return { data: null, error: part.error }
  return {
    data: {
      past: past.data!.map(toAppointment),
      access: access.data!.map((a) => ({ tenantId: a.tenant_id, canBook: a.can_book, canMove: a.can_move })),
      types: types.data!.map((x) => ({ id: x.id, tenantId: x.tenant_id, name: x.name, minutes: x.duration_min, kind: x.kind as AppointmentTypeInterface['kind'], changeHours: x.change_limit_hours, max: x.max_per_athlete, period: x.limit_period as AppointmentTypeInterface['period'] })),
    },
    error: null,
  }
}
export const supaFreeSlots = async (typeId: string, from: string, to: string, ignore?: string): Promise<Result<SlotInterface[]>> => {
  const { data, error } = await run(scheduling().rpc('free_slots', { p_type_id: typeId, p_from: from, p_to: to, ...(ignore && { p_ignore: ignore }) }))
  return error ? { data: null, error } : { data: data.map((s) => ({ startsAt: s.starts_at, place: s.location_name })), error: null }
}
export const supaBookingsLeft = (typeId: string, day: string) => run(scheduling().rpc('bookings_left', { p_type_id: typeId, p_day: day }))
export const supaPlace = async (id: string): Promise<Result<PlaceInterface | null>> => {
  const { data, error } = await run(scheduling().rpc('get_appointment_place', { p_id: id }))
  if (error) return { data: null, error }
  return { data: data[0] ? { address: data[0].address, directions: data[0].directions, videoUrl: data[0].video_url } : null, error: null }
}
export const supaBook = (id: string, typeId: string, startsAt: string) => run(scheduling().rpc('book_appointment', { p_id: id, p_type_id: typeId, p_starts_at: startsAt }))
export const supaChange = (id: string, startsAt: string) => run(scheduling().rpc('change_appointment', { p_id: id, p_starts_at: startsAt }))
export const supaConfirm = (id: string) => run(scheduling().rpc('confirm_appointment', { p_id: id }))
export const supaCancel = (id: string) => run(scheduling().rpc('cancel_appointment', { p_id: id }))
