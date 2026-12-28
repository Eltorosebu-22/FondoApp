import type { CalendarInterface } from '@/packages/types/CalendarInterface'
import { createDataSlice } from '../createDataSlice'

export const calendarSlice = createDataSlice<CalendarInterface>('calendar')
