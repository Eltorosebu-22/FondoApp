import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaRecordMax } from '@/packages/supabase/services/apiDelivery'
import { progressSlice } from '@/packages/store/slices/progress.slice'
import type { ProgressInterface } from '@/packages/types/ProgressInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useProgressStore = (initial: ProgressInterface) => {
  const t = useTranslations('athlete.progress')
  const { data: progress, save, isBusy } = useSection(progressSlice, (s) => s.progress.data, initial)
  const startRecordMax = (exerciseId: string, grams: number) => save('max', async () => { unwrap(await supaRecordMax(browserDb(), progress.athleteId, exerciseId, grams)) }, t('saved'))
  return { progress, isSaving: isBusy('max'), startRecordMax }
}
