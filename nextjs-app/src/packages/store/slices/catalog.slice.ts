import type { CatalogInterface } from '@/packages/types/WorkoutInterface'
import { createDataSlice } from '../createDataSlice'

export const catalogSlice = createDataSlice<CatalogInterface>('catalog')
