import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaRemoveTechniqueNote, supaSaveTechniqueNote } from '@/packages/supabase/services/apiTechnique'
import { techniqueSlice } from '@/packages/store/slices/technique.slice'
import type { TechniqueInterface } from '@/packages/types/TechniqueInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useTechniqueStore = (initial: TechniqueInterface) => {
  const t = useTranslations('athlete.technique')
  const { data, save, isBusy } = useSection(techniqueSlice, (s) => s.technique.data, initial)
  // El id lo pone quien escribe: un reintento no lo guarda dos veces.
  const startSave = (id: string, exerciseId: string, body: string) => save('note', async () => { unwrap(await supaSaveTechniqueNote(browserDb(), { id, athleteId: data.athleteId, exerciseId, body })) }, t('saved'))
  const startRemove = (id: string) => save(id, async () => { unwrap(await supaRemoveTechniqueNote(browserDb(), id)) }, t('removed'))
  return { notes: data.notes, isBusy, startSave, startRemove }
}
