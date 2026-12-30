import type { AssignmentInterface } from './AthleteDetailInterface'

export interface CalendarRoutineInterface { id: string; title: string; minutes: number | null; discipline: string }
export interface CalendarInterface {
  from: string
  days: number
  today: string
  athletes: { id: string; name: string }[]
  workouts: CalendarRoutineInterface[]
  assignments: AssignmentInterface[]
  busy: string[] // días con rutina más allá de lo que se ve (solo en la ficha del atleta)
}
