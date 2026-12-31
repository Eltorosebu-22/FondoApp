import type { PlanInterface } from '@/packages/types/PlanInterface'
import { createDataSlice } from '../createDataSlice'

export const planSlice = createDataSlice<PlanInterface>('plan')
