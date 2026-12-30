import type { SetResultInterface } from './AthleteDetailInterface'

export type DoneSetInterface = Omit<SetResultInterface, 'exercise_id' | 'rir'>
// Una vez que hizo un ejercicio. Sin series: lo hizo sin anotarlas.
export interface LastTimeInterface { exerciseId: string; day: string; sets: DoneSetInterface[] }
