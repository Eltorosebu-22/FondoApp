import type { DisciplineInterface, WorkoutInterface } from '@/packages/types/WorkoutInterface'
import { createDataSlice } from '../createDataSlice'

export interface WorkoutsInterface { workouts: WorkoutInterface[]; disciplines: DisciplineInterface[]; exerciseNames: Record<string, string>; max: number | null; canCreate: boolean }
export const workoutsSlice = createDataSlice<WorkoutsInterface>('workouts')
