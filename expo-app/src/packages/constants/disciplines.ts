import type { NavIconName } from '../ui/NavIcon'

// Los tipos de Afondo. Los propios de cada coach viven en la base (ADR-068).
export const DISCIPLINES = ['strength', 'hypertrophy', 'power', 'calisthenics', 'functional', 'hybrid', 'running', 'endurance', 'mobility'] as const
export type Discipline = (typeof DISCIPLINES)[number]

const ICONS: Record<Discipline, NavIconName> = {
  strength: 'strength', hypertrophy: 'strength', power: 'strength', calisthenics: 'functional', functional: 'functional', hybrid: 'hybrid', running: 'running', endurance: 'running', mobility: 'mobility',
}
export const disciplineIcon = (code: string | undefined): NavIconName => ICONS[code as Discipline] ?? 'workouts'

// La foto de Hoy la pone Afondo según el tipo de entrenamiento (brand.md §6). Son de muestra.
const PHOTOS: Partial<Record<Discipline, number>> = {
  strength: require('../../../assets/fotos/fuerza.jpg'), hypertrophy: require('../../../assets/fotos/fuerza.jpg'), power: require('../../../assets/fotos/fuerza.jpg'),
  running: require('../../../assets/fotos/carrera.jpg'), endurance: require('../../../assets/fotos/carrera.jpg'),
}
const OTHER_PHOTO: number = require('../../../assets/fotos/hibrido.jpg')
export const disciplinePhoto = (code: string) => PHOTOS[code as Discipline] ?? OTHER_PHOTO
export const isKnownDiscipline = (code: string): code is Discipline => DISCIPLINES.includes(code as Discipline)
