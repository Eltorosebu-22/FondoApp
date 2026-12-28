import type { AgendaInterface } from '@/packages/types/AppointmentInterface'
import { createDataSlice } from '../createDataSlice'

export const agendaSlice = createDataSlice<AgendaInterface>('agenda')
