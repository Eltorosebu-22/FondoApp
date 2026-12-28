import type { NoticeSettingsInterface } from '@/packages/types/SettingsInterface'
import { createDataSlice } from '../createDataSlice'

export const noticeSettingsSlice = createDataSlice<NoticeSettingsInterface>('noticeSettings')
