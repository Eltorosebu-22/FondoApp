import type { MaxInterface } from './AthleteDetailInterface'

export interface ProgressInterface { athleteId: string; canEdit: boolean; maxes: MaxInterface[]; zones: Record<string, number>; exercises: { id: string; name: string }[] }
