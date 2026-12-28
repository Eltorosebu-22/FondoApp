import type { NoticeInterface } from '@/packages/types/NoticeInterface'
import { createDataSlice } from '../createDataSlice'

export type NoticesInterface = { list: NoticeInterface[]; today: string; timezone: string }
export const noticesSlice = createDataSlice<NoticesInterface>('notices')
