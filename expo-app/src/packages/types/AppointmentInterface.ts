export type AppointmentStatus = 'requested' | 'scheduled' | 'confirmed' | 'declined' | 'expired' | 'cancelled'
export interface AppointmentInterface {
  id: string; tenantId: string; typeId: string | null; title: string; kind: 'in_person' | 'video'
  startsAt: string; endsAt: string; minutes: number; place: string | null
  isMine: boolean // la reservó la persona, no su coach
  status: AppointmentStatus; expiresAt: string | null
  move: { startsAt: string; place: string | null; expiresAt: string } | null // la hora que pidió y su coach no ha confirmado
}
export interface AppointmentTypeInterface { id: string; tenantId: string; name: string; minutes: number; kind: 'in_person' | 'video'; changeHours: number; max: number | null; period: 'day' | 'week' | 'month' | 'once' }
export interface BookingInterface { past: AppointmentInterface[]; access: { tenantId: string; canBook: boolean; canMove: boolean }[]; types: AppointmentTypeInterface[] }
export interface SlotInterface { startsAt: string; place: string | null }
export interface PlaceInterface { address: string | null; directions: string | null; videoUrl: string | null }
