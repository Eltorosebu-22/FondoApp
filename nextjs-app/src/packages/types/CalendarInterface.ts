import type { AssignmentInterface } from './AthleteDetailInterface'
import type { PausedInterface } from './EnrollmentInterface'

export interface CalendarRoutineInterface { id: string; title: string; minutes: number | null; discipline: string }
export interface CalendarInterface {
  from: string
  days: number
  today: string
  athletes: { id: string; name: string }[]
  workouts: CalendarRoutineInterface[]
  assignments: AssignmentInterface[]
  paused: PausedInterface[] // escondidas por una pausa sin fecha: van en gris
  busy: string[] // días con rutina más allá de lo que se ve (solo en la ficha del atleta)
}
