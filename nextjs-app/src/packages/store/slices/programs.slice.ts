import type { ProgramRowInterface } from '@/packages/types/ProgramInterface'
import { createDataSlice } from '../createDataSlice'

export interface ProgramsInterface { programs: ProgramRowInterface[]; hasPlan: boolean }
export const programsSlice = createDataSlice<ProgramsInterface>('programs')
