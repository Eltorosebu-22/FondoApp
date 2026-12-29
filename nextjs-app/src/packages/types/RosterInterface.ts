import type { Discipline } from '@/packages/constants/disciplines'

export type AttentionInterface =
  | { type: 'missed'; count: number }
  | { type: 'idle'; days: number }
  | { type: 'no_workouts' }
  | { type: 'high_effort'; effort: number; times: number }

export interface AthleteInterface {
  userId: string
  relationshipId: string
  name: string
  whatsapp: string | null
  discipline: Discipline | null // La que más le asignas
  status: 'active' | 'frozen'
  assigned: number
  completed: number
  effort: number | null
  lastDone: string | null
  weekDone: number
  weekTotal: number
  attention: AttentionInterface[]
}
export interface RequestInterface { id: string; userId: string; name: string; message: string | null }
export interface InviteCodeInterface { id: string; code: string; label: string | null; expiresAt: string }
export interface SeatsInterface { max: number; choiceUntil: string | null; graceUntil: string | null }
export interface RosterInterface {
  athletes: AthleteInterface[]
  requests: RequestInterface[]
  codes: InviteCodeInterface[]
  seats: SeatsInterface
  today: string
}
