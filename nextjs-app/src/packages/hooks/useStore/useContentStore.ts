import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaDeleteContent, supaSaveContent } from '@/packages/supabase/services/apiContent'
import { supaShareWorkout } from '@/packages/supabase/services/apiWorkouts'
import { contentSlice } from '@/packages/store/slices/content.slice'
import type { ContentItemInterface, ContentPageInterface } from '@/packages/types/ContentInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useContentStore = (initial: ContentPageInterface) => {
  const t = useTranslations('content')
  const { data, save, isBusy } = useSection(contentSlice, (s) => s.content.data, initial)
  // Una rutina no se copia aquí: solo cambia quién la ve.
  const startSave = (item: ContentItemInterface) => save('content', async () => {
    unwrap(item.kind === 'workout' ? await supaShareWorkout(browserDb(), item.id, item.audience) : await supaSaveContent(browserDb(), item))
  }, t('saved'))
  const startRemove = (item: ContentItemInterface) => save('content', async () => {
    unwrap(item.kind === 'workout' ? await supaShareWorkout(browserDb(), item.id, 'private') : await supaDeleteContent(browserDb(), item.id, !item.isDeleted))
  }, t(item.isDeleted ? 'restored' : 'removed'))
  return { data, isSaving: isBusy('content'), startSave, startRemove }
}
