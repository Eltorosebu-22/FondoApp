import type { NavIconName } from '@/packages/ui/NavIcon'

// Los tipos de Afondo. Los propios de cada coach viven en la base (ADR-068).
export const DISCIPLINES = ['strength', 'hypertrophy', 'power', 'calisthenics', 'functional', 'hybrid', 'running', 'endurance', 'mobility'] as const
export type Discipline = (typeof DISCIPLINES)[number]

const ICONS: Record<Discipline, NavIconName> = {
  strength: 'strength', hypertrophy: 'strength', power: 'strength', calisthenics: 'functional', functional: 'functional', hybrid: 'hybrid', running: 'running', endurance: 'running', mobility: 'mobility',
}
export const disciplineIcon = (code: string | undefined): NavIconName => ICONS[code as Discipline] ?? 'workouts'
