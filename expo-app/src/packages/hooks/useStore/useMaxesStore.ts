import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { planSlice } from '@/packages/store/slices/plan.slice'
import { store, useAppDispatch } from '@/packages/store/store'
import { supaRecordMax } from '@/packages/supabase/services/apiLogs'
import { describeError } from '@/packages/utils/errors'
import { unwrap } from '@/packages/utils/result'
import { newId } from '@/packages/utils/training'

export const useMaxesStore = () => {
  const dispatch = useAppDispatch()
  const { t } = useTranslation()
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [isSaved, setIsSaved] = useState(false)

  const startSave = async (list: { exerciseId: string; name: string; grams: number }[]): Promise<boolean> => {
    setIsSaving(true)
    setError('')
    setIsSaved(false)
    try {
      for (const { exerciseId, name, grams } of list) {
        unwrap(await supaRecordMax({ id: newId(), exerciseId, grams }))
        const plan = store.getState().plan.data
        if (plan) dispatch(planSlice.actions.patch({ maxes: [{ exerciseId, baseId: null, grams, name, at: new Date().toISOString(), byAthlete: true }, ...plan.maxes] }))
      }
      setIsSaved(true)
      return true
    } catch (raw) {
      const found = describeError(raw)
      setError('text' in found ? found.text : t(found.key === 'network' ? 'history.needsSignal' : `error.${found.key}`))
      return false
    } finally {
      setIsSaving(false)
    }
  }
  return { isSaving, error, isSaved, startSave }
}
