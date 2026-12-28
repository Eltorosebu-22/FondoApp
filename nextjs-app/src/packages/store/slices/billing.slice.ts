import type { BillingInterface } from '@/packages/types/BillingInterface'
import { createDataSlice } from '../createDataSlice'

export const billingSlice = createDataSlice<BillingInterface>('billing')
