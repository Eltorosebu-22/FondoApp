// phases: una por semana. base, build, peak, deload, lo que escriba el coach, o vacío.
export interface ProgramRowInterface { id: string; title: string; goal: string; phases: string[]; deleted: boolean; followers: number }
// Una rutina puesta en un día. Es una copia: ya no depende de la plantilla de la que salió.
export interface ProgramDayInterface { id: string; week: number; weekday: number; title: string; minutes: number | null; workoutId: string | null; isCustom: boolean }
export interface ProgramInterface { id: string; title: string; goal: string; phases: string[]; version: number; days: ProgramDayInterface[] }
export interface TemplateInterface { id: string; title: string; minutes: number | null; discipline: string }

// Los mismos cambios que entiende training.apply_program_changes.
export type ProgramChange =
  | { op: 'rename'; title?: string; objective?: string }
  | { op: 'phase'; week: number; phase: string }
  | { op: 'insert_week' | 'remove_week'; week: number }
  | { op: 'add'; id: string; workout_id: string; week: number; weekday: number }
  | { op: 'copy'; id: string; from_id: string; week: number; weekday: number }
  | { op: 'move' | 'restore'; id: string; week: number; weekday: number }
  | { op: 'remove'; id: string }
