import type { AdminInterface } from '@/packages/types/AdminInterface'
import { createDataSlice } from '../createDataSlice'

export const adminSlice = createDataSlice<AdminInterface>('admin')
