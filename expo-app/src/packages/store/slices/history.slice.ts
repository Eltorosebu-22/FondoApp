import type { HistoryInterface } from '@/packages/types/HistoryInterface'
import { createDataSlice } from '../createDataSlice'

export const historySlice = createDataSlice<HistoryInterface>('history')
