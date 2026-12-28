import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaMarkRead } from '@/packages/supabase/services/apiNotices'
import { noticesSlice, type NoticesInterface } from '@/packages/store/slices/notices.slice'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useNoticesStore = (initial: NoticesInterface) => {
  const t = useTranslations('notices')
  const { data, save, patch, isBusy } = useSection(noticesSlice, (s) => s.notices.data, initial)
  const startRead = (id?: string) => {
    patch({ list: data.list.map((n) => (!id || n.id === id ? { ...n, isRead: true } : n)) })
    return save('notices', async () => { unwrap(await supaMarkRead(browserDb(), id ? [id] : undefined)) }, id ? undefined : t('allRead'))
  }
  return { ...data, isSaving: isBusy('notices'), startRead }
}
