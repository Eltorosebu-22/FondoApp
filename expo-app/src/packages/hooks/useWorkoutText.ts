import { useTranslation } from 'react-i18next'
import { isKnownDiscipline } from '../constants/disciplines'
import type { AssignmentInterface } from '../types/PlanInterface'

export const useWorkoutText = () => {
  const { t } = useTranslation()
  // El nombre de un tipo propio del coach no lo lee el atleta: se omite.
  const typeOf = (w: AssignmentInterface) => (isKnownDiscipline(w.discipline) ? t(`disciplines.${w.discipline}`) : '')
  const describe = (w: AssignmentInterface, coach = ''): string =>
    [typeOf(w), w.minutes !== null && t('today.minutes', { count: w.minutes }), coach && t('today.with', { name: coach })].filter(Boolean).join(', ')
  const statusOf = (w: AssignmentInterface): string => (w.status === 'completed' ? t('today.done') : w.status === 'in_progress' ? t('today.started') : '')
  return { typeOf, describe, statusOf }
}
