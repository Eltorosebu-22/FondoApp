export interface HomeInterface {
  name: string
  today: string
  hasPlan: boolean
  workouts: number
  appointments: number
  sessions: { id: string; athleteId: string; title: string; status: 'scheduled' | 'in_progress' | 'completed' }[]
}
