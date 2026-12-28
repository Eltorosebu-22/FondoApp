import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaEndRelationship, supaUnfreezeAthlete } from '@/packages/supabase/services/apiRoster'
import { athleteSlice } from '@/packages/store/slices/athlete.slice'
import type { AthleteProfileInterface } from '@/packages/types/AthleteDetailInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useAthleteStore = (initial: AthleteProfileInterface) => {
  const router = useRouter()
  const t = useTranslations('athlete')
  const { data: athlete, save, isBusy } = useSection(athleteSlice, (s) => s.athlete.data, initial)
  const startEnd = () => save('end', async () => {
    unwrap(await supaEndRelationship(browserDb(), athlete.relationshipId))
    router.replace('/atletas')
  }, t('end.done', { name: athlete.name }))
  const startUnfreeze = () => save('unfreeze', async () => { unwrap(await supaUnfreezeAthlete(browserDb(), athlete.userId)) }, t('unfrozen', { name: athlete.name }))
  return { athlete, isBusy, startEnd, startUnfreeze }
}
