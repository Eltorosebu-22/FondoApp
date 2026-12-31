import type { AgendaInterface, AppointmentInterface, AppointmentTypeInterface, BookingAccess, BookingInterface, BookingRulesInterface, LocationInterface, RuleInterface } from '@/packages/types/AppointmentInterface'
import type { Json, Tables } from '@/packages/types/database'
import { addDays, instantOf } from '@/packages/utils/dates'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'
import { supaReadActiveAthletes } from './apiRoster'

type Row<T extends 'appointment_types' | 'locations'> = Tables<{ schema: 'scheduling' }, T>
const toType = (t: Omit<Row<'appointment_types'>, 'booking_role'>): AppointmentTypeInterface => ({
  id: t.id, name: t.name, minutes: t.duration_min, kind: t.kind as AppointmentTypeInterface['kind'],
  autoConfirm: t.auto_confirm, changeLimitHours: t.change_limit_hours, max: t.max_per_athlete, period: t.limit_period as AppointmentTypeInterface['period'],
})
const toLocation = (l: Row<'locations'>): LocationInterface => ({ id: l.id, name: l.name, address: l.address ?? '', directions: l.directions ?? '' })
const readTypes = (db: Db, tenantId: string) => run(db.schema('scheduling').from('appointment_types').select('*').eq('tenant_id', tenantId).is('deleted_at', null).order('created_at'))
const readLocations = (db: Db, tenantId: string) => run(db.schema('scheduling').from('locations').select('*').eq('tenant_id', tenantId).is('deleted_at', null).order('created_at'))
const readDaysOff = (db: Db, tenantId: string, from: string) => run(db.schema('scheduling').from('days_off').select('day').eq('tenant_id', tenantId).gte('day', from).order('day'))

const COLUMNS = 'id, athlete_user_id, title, kind, starts_at, ends_at, location_id, location_name, status, series_id, as_guest, move_starts_at, move_location_name, move_expires_at'
export const supaReadAgenda = async (db: Db, tenantId: string, timezone: string, from: string, today: string): Promise<Result<AgendaInterface>> => {
  const now = new Date().toISOString()
  const table = () => db.schema('scheduling').from('appointments').select(COLUMNS).eq('tenant_id', tenantId)
  const [week, requests, moves, people, guests, types, locations, off, contact] = await Promise.all([
    run(table().in('status', ['requested', 'scheduled', 'confirmed']).gte('starts_at', instantOf(from, 0, timezone).toISOString()).lt('starts_at', instantOf(addDays(from, 7), 0, timezone).toISOString()).order('starts_at')),
    run(table().eq('status', 'requested').gt('expires_at', now).order('starts_at')),
    run(table().gt('move_expires_at', now).order('starts_at')),
    run(db.schema('identity').rpc('list_my_athletes')),
    run(db.schema('identity').rpc('list_my_requesters')),
    readTypes(db, tenantId), readLocations(db, tenantId), readDaysOff(db, tenantId, from),
    run(db.schema('coaching').from('coach_contacts').select('video_room_url').eq('tenant_id', tenantId).maybeSingle()),
  ])
  for (const part of [week, requests, moves, people, types, locations]) if (part.error) return part
  const names = new Map<string, { name: string; whatsapp: string | null }>()
  guests.data?.forEach((p) => names.set(p.user_id, { name: p.full_name, whatsapp: null }))
  people.data?.forEach((p) => names.set(p.user_id, { name: p.full_name, whatsapp: p.contact_whatsapp }))
  const open = new Set(requests.data?.map((r) => r.id))
  const toAppointment = (a: NonNullable<typeof week.data>[number]): AppointmentInterface => ({
    id: a.id, athleteId: a.athlete_user_id, name: names.get(a.athlete_user_id)?.name ?? '', whatsapp: names.get(a.athlete_user_id)?.whatsapp ?? null,
    isGuest: a.as_guest, title: a.title, kind: a.kind as AppointmentInterface['kind'], startsAt: a.starts_at, endsAt: a.ends_at, locationId: a.location_id,
    place: a.location_name, status: a.status as AppointmentInterface['status'], seriesId: a.series_id,
    move: a.move_starts_at && a.move_expires_at && a.move_expires_at > now ? { startsAt: a.move_starts_at, place: a.move_location_name } : null,
  })
  return {
    data: {
      from, today, now, timezone,
      // Una solicitud vencida ya no ocupa lugar aunque la tarea aún no la cierre.
      appointments: (week.data ?? []).filter((a) => a.status !== 'requested' || open.has(a.id)).map(toAppointment),
      requests: (requests.data ?? []).map(toAppointment), moves: (moves.data ?? []).map(toAppointment),
      athletes: (people.data ?? []).filter((p) => p.status === 'active').map((p) => ({ id: p.user_id, name: p.full_name })).sort((a, b) => a.name.localeCompare(b.name, 'es')),
      types: (types.data ?? []).map(toType), locations: (locations.data ?? []).map(toLocation),
      daysOff: (off.data ?? []).map((d) => d.day), hasVideoRoom: Boolean(contact.data?.video_room_url),
    },
    error: null,
  }
}

export const supaReadBooking = async (db: Db, tenantId: string, today: string): Promise<Result<BookingInterface>> => {
  const s = db.schema('scheduling')
  const [rules, settings, off, locations, types, limits, athletes, access] = await Promise.all([
    run(s.from('availability_rules').select('weekday, start_min, end_min, location_id').eq('tenant_id', tenantId).order('weekday').order('start_min')),
    run(s.from('booking_settings').select('*').eq('tenant_id', tenantId).maybeSingle()),
    readDaysOff(db, tenantId, today), readLocations(db, tenantId), readTypes(db, tenantId),
    run(s.from('athlete_limits').select('type_id, athlete_user_id, max_per_athlete').eq('tenant_id', tenantId)),
    supaReadActiveAthletes(db),
    run(s.from('athlete_access').select('athlete_user_id, can_move').eq('tenant_id', tenantId).eq('can_book', true)),
  ])
  for (const part of [rules, settings, off, locations, types, limits, athletes, access]) if (part.error) return part
  const b = settings.data
  const allowed = new Map((access.data ?? []).map((a) => [a.athlete_user_id, a.can_move ? 'move' as const : 'book' as const]))
  return {
    data: {
      today,
      rules: (rules.data ?? []).map((r) => ({ weekday: r.weekday, start: r.start_min, end: r.end_min, locationId: r.location_id })),
      settings: { noticeHours: b?.min_notice_hours ?? 12, bufferMin: b?.buffer_min ?? 0, maxPerDay: b?.max_per_day ?? null, windowWeeks: b?.window_weeks ?? 4 },
      daysOff: (off.data ?? []).map((d) => d.day), locations: (locations.data ?? []).map(toLocation), types: (types.data ?? []).map(toType),
      limits: (limits.data ?? []).map((l) => ({ typeId: l.type_id, athleteId: l.athlete_user_id, max: l.max_per_athlete })), athletes: (athletes.data ?? []).map((a) => ({ ...a, access: allowed.get(a.id) ?? 'none' })),
    },
    error: null,
  }
}

export type AppointmentForm = { startsAt: string; minutes: number; kind: AppointmentInterface['kind']; locationId: string | null }
const place = (form: AppointmentForm) => ({ p_starts_at: form.startsAt, p_duration_min: form.minutes, p_kind: form.kind, ...(form.locationId ? { p_location_id: form.locationId } : {}) })
export const supaCreateAppointment = (db: Db, id: string, athleteId: string, form: AppointmentForm, typeId: string | null, weeks: number) =>
  run(db.schema('scheduling').rpc('create_appointment', { p_id: id, p_athlete_user_id: athleteId, ...place(form), ...(typeId ? { p_type_id: typeId } : {}), p_weeks: weeks }))
export const supaMoveAppointment = (db: Db, id: string, form: AppointmentForm) => run(db.schema('scheduling').rpc('move_appointment', { p_id: id, ...place(form) }))
export const supaRespondAppointment = (db: Db, id: string, accept: boolean) => run(db.schema('scheduling').rpc('respond_appointment', { p_id: id, p_accept: accept }))
export const supaRespondMove = (db: Db, id: string, startsAt: string, accept: boolean) => run(db.schema('scheduling').rpc('respond_move', { p_id: id, p_starts_at: startsAt, p_accept: accept }))
export const supaCancelAppointment = (db: Db, id: string, following: boolean) => run(db.schema('scheduling').rpc('cancel_appointment', { p_id: id, p_following: following }))

export const supaSaveAvailability = (db: Db, rules: RuleInterface[]) =>
  run(db.schema('scheduling').rpc('save_availability', { p_rules: rules.map((r) => ({ weekday: r.weekday, start_min: r.start, end_min: r.end, location_id: r.locationId })) as Json }))
export const supaSaveBookingRules = (db: Db, s: BookingRulesInterface) =>
  run(db.schema('scheduling').rpc('save_booking_settings', { p_min_notice_hours: s.noticeHours, p_buffer_min: s.bufferMin, p_max_per_day: s.maxPerDay as number, p_window_weeks: s.windowWeeks }))
export const supaSetDayOff = (db: Db, day: string, off: boolean) => run(db.schema('scheduling').rpc('set_day_off', { p_day: day, p_off: off }))
export const supaSaveLocation = (db: Db, l: LocationInterface) =>
  run(db.schema('scheduling').rpc('save_location', { p_id: l.id, p_name: l.name, ...(l.address.trim() ? { p_address: l.address } : {}), ...(l.directions.trim() ? { p_directions: l.directions } : {}) }))
export const supaDeleteLocation = (db: Db, id: string) => run(db.schema('scheduling').rpc('delete_location', { p_id: id }))
export const supaSaveType = (db: Db, t: AppointmentTypeInterface) =>
  run(db.schema('scheduling').rpc('save_appointment_type', {
    p_id: t.id, p_name: t.name, p_duration_min: t.minutes, p_kind: t.kind, p_auto_confirm: t.autoConfirm,
    p_change_limit_hours: t.changeLimitHours, p_max_per_athlete: t.max as number, p_limit_period: t.period,
  }))
export const supaDeleteType = (db: Db, id: string) => run(db.schema('scheduling').rpc('delete_appointment_type', { p_id: id }))
export const supaSetAccess = (db: Db, athleteIds: string[], access: BookingAccess) =>
  run(db.schema('scheduling').rpc('set_athlete_booking', { p_athlete_ids: athleteIds, p_can_book: access !== 'none', p_can_move: access === 'move' }))
export const supaSetAthleteLimit = (db: Db, typeId: string, athleteId: string, max: number | null) =>
  run(db.schema('scheduling').rpc('set_athlete_limit', { p_type_id: typeId, p_athlete_user_id: athleteId, p_max: max as number }))
