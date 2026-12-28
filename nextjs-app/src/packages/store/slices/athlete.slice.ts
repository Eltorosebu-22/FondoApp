import type { AthleteProfileInterface } from '@/packages/types/AthleteDetailInterface'
import { createDataSlice } from '../createDataSlice'

export const athleteSlice = createDataSlice<AthleteProfileInterface>('athlete')
