import type { SettingsInterface } from '@/packages/types/SettingsInterface'
import { createDataSlice } from '../createDataSlice'

export const settingsSlice = createDataSlice<SettingsInterface>('settings')
