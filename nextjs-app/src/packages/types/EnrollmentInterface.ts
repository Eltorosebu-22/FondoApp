// Un programa que sigue un atleta. title y phases son su copia: no cambian al editar la plantilla.
// gaps: lo que se ha recorrido, en orden. pausedUntil null con pausedFrom = pausa sin fecha; ahí end es la fecha en que terminaba.
export interface EnrollmentInterface {
  id: string; athleteId: string; programId: string; title: string; phases: string[]; isMain: boolean; anchor: string; start: string; end: string; syncedAt: string
  gaps: { from: string; days: number }[]; isEndFixed: boolean; pausedFrom: string | null; pausedUntil: string | null; goal: { name: string; date: string } | null
}
// Lo que hace falta para poner un programa: offsets = días desde el día 1, uno por rutina.
export interface ProgramPlanInterface { id: string; title: string; goal: string; phases: string[]; offsets: number[] }
export interface PreviewInterface { athleteId: string; busyDays: number; crowded: { date: string; total: number }[]; main: { title: string; end: string } | null; addons: number }
export interface FollowerInterface { enrollmentId: string; name: string; adjusted: number; isStale: boolean; isPaused: boolean }
export type EnrollAs = 'main' | 'replace' | 'addon'
// Una rutina escondida por una pausa sin fecha. Solo la ve el coach.
export interface PausedInterface { id: string; athleteId: string; enrollmentId: string; title: string; date: string }
export type MoveEnd = 'extend' | 'keep'
