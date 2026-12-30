import type { EnrollmentInterface, ProgramPlanInterface } from '@/packages/types/EnrollmentInterface'
import { createDataSlice } from '../createDataSlice'

export interface EnrollmentsInterface { today: string; athletes: { id: string; name: string }[]; programs: ProgramPlanInterface[]; enrollments: EnrollmentInterface[] }
export const enrollmentsSlice = createDataSlice<EnrollmentsInterface>('enrollments')
