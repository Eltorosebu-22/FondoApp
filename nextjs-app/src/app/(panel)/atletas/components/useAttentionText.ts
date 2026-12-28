import { useTranslations } from 'next-intl'
import type { AttentionInterface } from '@/packages/types/RosterInterface'

export const useAttentionText = () => {
  const t = useTranslations('roster.attention')
  return (reason: AttentionInterface): string => {
    switch (reason.type) {
      case 'missed': return t('missed', { count: reason.count })
      case 'idle': return t('idle', { days: reason.days })
      case 'high_effort': return t('high_effort', { effort: reason.effort, times: reason.times })
      default: return t('no_workouts')
    }
  }
}
