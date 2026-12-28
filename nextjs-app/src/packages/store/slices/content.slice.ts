import type { ContentPageInterface } from '@/packages/types/ContentInterface'
import { createDataSlice } from '../createDataSlice'

export const contentSlice = createDataSlice<ContentPageInterface>('content')
