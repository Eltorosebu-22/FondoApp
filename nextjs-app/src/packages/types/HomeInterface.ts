export interface HomeInterface {
  name: string
  today: string
  hasPlan: boolean
  workouts: number
  appointments: number
  programs: { athleteId: string; kind: 'paused' | 'ending'; title: string; date: string }[] // en pausa sin fecha, o se acaba en 5 días y no sigue otro
  sessions: { id: string; athleteId: string; title: string; status: 'scheduled' | 'in_progress' | 'completed' }[]
}
