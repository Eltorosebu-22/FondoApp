import type { BookingInterface } from '@/packages/types/AppointmentInterface'
import { createDataSlice } from '../createDataSlice'

export const bookingSlice = createDataSlice<BookingInterface>('booking')
