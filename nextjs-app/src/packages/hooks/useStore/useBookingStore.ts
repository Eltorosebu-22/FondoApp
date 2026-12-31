import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import {
  supaDeleteLocation, supaDeleteType, supaSaveAvailability, supaSaveBookingRules, supaSaveLocation, supaSaveType, supaSetAccess, supaSetAthleteLimit, supaSetDayOff,
} from '@/packages/supabase/services/apiAppointments'
import { bookingSlice } from '@/packages/store/slices/booking.slice'
import type { AppointmentTypeInterface, BookingAccess, BookingInterface, BookingRulesInterface, LocationInterface, RuleInterface } from '@/packages/types/AppointmentInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

// Lo que decide cuándo, dónde y qué se puede reservar.
export const useBookingStore = (initial: BookingInterface) => {
  const t = useTranslations('booking')
  const { data: booking, save, isBusy, notify } = useSection(bookingSlice, (s) => s.booking.data, initial)
  const startSaveRules = (rules: RuleInterface[]) => save('rules', async () => { unwrap(await supaSaveAvailability(browserDb(), rules)) }, t('hours.saved'))
  const startSaveSettings = (settings: BookingRulesInterface) => save('settings', async () => { unwrap(await supaSaveBookingRules(browserDb(), settings)) }, t('rules.saved'))
  const startDayOff = (day: string, off: boolean) => save('dayOff', async () => { unwrap(await supaSetDayOff(browserDb(), day, off)) }, t(off ? 'daysOff.added' : 'daysOff.removed'))
  const startSaveLocation = (location: LocationInterface) => save('location', async () => { unwrap(await supaSaveLocation(browserDb(), location)) }, t('saved', { name: location.name }))
  const startDeleteLocation = (location: LocationInterface) => save('location', async () => { unwrap(await supaDeleteLocation(browserDb(), location.id)) }, t('deleted', { name: location.name }))
  const startSaveType = (type: AppointmentTypeInterface) => save('type', async () => { unwrap(await supaSaveType(browserDb(), type)) }, t('saved', { name: type.name }))
  const startDeleteType = (type: AppointmentTypeInterface) => save('type', async () => { unwrap(await supaDeleteType(browserDb(), type.id)) }, t('deleted', { name: type.name }))
  const startAccess = (athleteIds: string[], access: BookingAccess, name: string) => save('access', async () => { unwrap(await supaSetAccess(browserDb(), athleteIds, access)) }, t(`access.done.${access}`, { name }))
  const startLimit = (typeId: string, athleteId: string, max: number | null) => save('limit', async () => { unwrap(await supaSetAthleteLimit(browserDb(), typeId, athleteId, max)) }, t('types.exceptionSaved'))
  return { booking, isBusy, notify, startSaveRules, startSaveSettings, startDayOff, startSaveLocation, startDeleteLocation, startSaveType, startDeleteType, startLimit, startAccess }
}
