// Un programa que sigue un atleta. title y phases son su copia: no cambian al editar la plantilla.
export interface EnrollmentInterface { id: string; athleteId: string; programId: string; title: string; phases: string[]; isMain: boolean; anchor: string; start: string; end: string; syncedAt: string }
// Lo que hace falta para poner un programa: offsets = días desde el día 1, uno por rutina.
export interface ProgramPlanInterface { id: string; title: string; phases: string[]; offsets: number[] }
export interface PreviewInterface { athleteId: string; busyDays: number; crowded: { date: string; total: number }[]; main: { title: string; end: string } | null; addons: number }
export interface FollowerInterface { enrollmentId: string; name: string; adjusted: number; isStale: boolean }
export type EnrollAs = 'main' | 'replace' | 'addon'
