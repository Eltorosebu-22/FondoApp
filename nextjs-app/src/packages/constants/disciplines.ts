export const DISCIPLINES = ['strength', 'running', 'hybrid', 'mobility', 'functional'] as const
export type Discipline = (typeof DISCIPLINES)[number]
