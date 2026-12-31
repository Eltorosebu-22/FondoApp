import type { BookingInterface } from '@/packages/types/AppointmentInterface'
import { createDataSlice } from '../createDataSlice'

// Con quién puede reservar y sus citas pasadas. Las próximas van en el plan, que Hoy también usa.
export const bookingSlice = createDataSlice<BookingInterface>('booking')
