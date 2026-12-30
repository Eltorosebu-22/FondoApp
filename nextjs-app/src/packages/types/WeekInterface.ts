import type { AssignmentInterface } from './AthleteDetailInterface'
import type { ContentInterface } from './WorkoutInterface'

// Lo asignado con su copia: lo que de verdad ve el atleta, no la rutina original.
export interface WeekWorkoutInterface extends Pick<AssignmentInterface, 'id' | 'title' | 'date' | 'status' | 'isCustom' | 'minutes'> {
  content: ContentInterface
  names: Record<string, string>
}
export interface WeekInterface { from: string; today: string; workouts: WeekWorkoutInterface[] }
