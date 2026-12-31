import type { FeesInterface } from '@/packages/types/FeesInterface'
import { createDataSlice } from '../createDataSlice'

export const feesSlice = createDataSlice<FeesInterface>('fees')
