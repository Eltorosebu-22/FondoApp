import type { UnitsInterface } from './SessionInterface'
import type { ContentInterface } from './WorkoutInterface'

export interface ExerciseInterface {
  id: string; name: string; video_url: string | null; technique_notes: string | null
  muscles: { code: string; role: 'primary' | 'secondary'; region_code: string }[]
}
// Una rutina puesta por el coach, con la copia exacta que le tocó.
export interface AssignmentInterface {
  id: string; tenantId: string; snapshotId: string; title: string; discipline: string; minutes: number | null; date: string
  status: 'scheduled' | 'in_progress' | 'completed'
  notes: string; content: ContentInterface; exercises: ExerciseInterface[]
}
export interface CoachInterface { tenantId: string; name: string; isActive: boolean }
export interface MaxInterface { exerciseId: string | null; baseId: string | null; grams: number; name?: string; at?: string; byAthlete?: boolean; tenantId?: string | null }
export interface TechniqueNoteInterface { id: string; tenantId: string; exerciseId: string; text: string }
export interface AppointmentInterface { id: string; tenantId: string; startsAt: string; minutes: number; place: string | null }
export interface PlanInterface {
  name: string; units: UnitsInterface; coaches: CoachInterface[]; workouts: AssignmentInterface[]
  maxes: MaxInterface[]; notes: TechniqueNoteInterface[]; next: AppointmentInterface | null
  readAt: number
}
