import type { ProgressInterface } from '@/packages/types/ProgressInterface'
import { createDataSlice } from '../createDataSlice'

export const progressSlice = createDataSlice<ProgressInterface>('progress')
