import type { ProfilePageInterface } from '@/packages/types/ProfileInterface'
import { createDataSlice } from '../createDataSlice'

export const profileSlice = createDataSlice<ProfilePageInterface>('profile')
