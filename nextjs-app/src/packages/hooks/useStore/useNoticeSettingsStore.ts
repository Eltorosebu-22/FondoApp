import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaSaveNoticeSettings } from '@/packages/supabase/services/apiNotices'
import { noticeSettingsSlice } from '@/packages/store/slices/noticeSettings.slice'
import type { NoticeSettingsInterface } from '@/packages/types/SettingsInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

// Cada interruptor se guarda al tocarlo. Si falla, vuelve a como estaba.
export const useNoticeSettingsStore = (initial: NoticeSettingsInterface) => {
  const t = useTranslations('common')
  const { data: settings, save, patch, isBusy } = useSection(noticeSettingsSlice, (s) => s.noticeSettings.data, initial)
  const startChange = async (changes: Partial<NoticeSettingsInterface>) => {
    const before = Object.fromEntries(Object.keys(changes).map((key) => [key, settings[key as keyof NoticeSettingsInterface]]))
    patch(changes)
    const isSaved = await save('noticeSettings', async () => { unwrap(await supaSaveNoticeSettings(browserDb(), changes)) }, t('saved'))
    if (!isSaved) patch(before)
  }
  return { settings, isSaving: isBusy('noticeSettings'), startChange }
}
