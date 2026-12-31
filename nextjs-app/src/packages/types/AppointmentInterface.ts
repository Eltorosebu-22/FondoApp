export type Kind = 'in_person' | 'video'
export type AppointmentStatus = 'requested' | 'scheduled' | 'confirmed'
export type LimitPeriod = 'day' | 'week' | 'month' | 'once'

export interface PersonInterface { id: string; name: string; whatsapp: string | null; status: 'active' | 'frozen' | 'guest' }
export interface AppointmentInterface {
  id: string; athleteId: string; name: string; whatsapp: string | null; isGuest: boolean; title: string; kind: Kind
  startsAt: string; endsAt: string; locationId: string | null; place: string | null; status: AppointmentStatus; seriesId: string | null
  // La hora que pide el atleta. La cita no se mueve hasta que el coach lo confirma.
  move: { startsAt: string; place: string | null } | null
}
export interface LocationInterface { id: string; name: string; address: string; directions: string }
export interface AppointmentTypeInterface {
  id: string; name: string; minutes: number; kind: Kind; autoConfirm: boolean; changeLimitHours: number; max: number | null; period: LimitPeriod
}
export interface AgendaInterface {
  from: string; today: string; now: string; timezone: string; appointments: AppointmentInterface[]; requests: AppointmentInterface[]; moves: AppointmentInterface[]
  athletes: { id: string; name: string }[]; locations: LocationInterface[]; types: AppointmentTypeInterface[]; daysOff: string[]; hasVideoRoom: boolean
}
// Lo que el coach le deja hacer a cada atleta. Por defecto, nada: el coach pone las citas (ADR-085).
export type BookingAccess = 'none' | 'book' | 'move'
export interface RuleInterface { weekday: number; start: number; end: number; locationId: string | null }
export interface BookingRulesInterface { noticeHours: number; bufferMin: number; maxPerDay: number | null; windowWeeks: number }
export interface BookingInterface {
  today: string; rules: RuleInterface[]; settings: BookingRulesInterface; daysOff: string[]; locations: LocationInterface[]
  types: AppointmentTypeInterface[]; limits: { typeId: string; athleteId: string; max: number }[]; athletes: { id: string; name: string; access: BookingAccess }[]
}
