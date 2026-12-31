import type { AppointmentInterface, AppointmentStatus, AppointmentTypeInterface } from '../types/AppointmentInterface'

const HOUR = 3_600_000
const isPast = (instant: string | null) => instant !== null && Date.parse(instant) <= Date.now()

// Lo leído puede llevar horas en el teléfono: lo que ya venció se dice vencido aunque la base no lo haya marcado.
export const statusOf = (a: AppointmentInterface): AppointmentStatus => (a.status === 'requested' && isPast(a.expiresAt) ? 'expired' : a.status)
export const isLive = (a: AppointmentInterface) => ['requested', 'scheduled', 'confirmed'].includes(statusOf(a)) && !isPast(a.endsAt)
export const isSet = (a: AppointmentInterface) => isLive(a) && a.status !== 'requested'
export const hasStarted = (a: AppointmentInterface) => isPast(a.startsAt)
export const moveOf = (a: AppointmentInterface) => (a.move && isSet(a) && !isPast(a.move.expiresAt) ? a.move : null)
// Faltan menos horas de las que pide su coach para cambios.
export const isLate = (a: AppointmentInterface, type?: AppointmentTypeInterface) => type !== undefined && a.status !== 'requested' && Date.parse(a.startsAt) - type.changeHours * HOUR < Date.now()
