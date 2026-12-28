import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaCloseOthers, supaSendRecovery } from '@/packages/supabase/services/apiAuth'
import { supaSaveAccount, supaSaveContact, supaSavePreferences } from '@/packages/supabase/services/apiSettings'
import { settingsSlice } from '@/packages/store/slices/settings.slice'
import type { AccountInterface, ContactInterface, PreferencesInterface, SettingsInterface } from '@/packages/types/SettingsInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useSettingsStore = (initial: SettingsInterface) => {
  const t = useTranslations('settings')
  const { data: settings, save, isBusy } = useSection(settingsSlice, (s) => s.settings.data, initial)
  const startAccount = (account: AccountInterface) => save('settings', async () => { unwrap(await supaSaveAccount(browserDb(), account)) }, t('saved'))
  const startContact = (contact: ContactInterface) => save('settings', async () => { unwrap(await supaSaveContact(browserDb(), contact)) }, t('saved'))
  const startPreferences = (preferences: PreferencesInterface) => save('settings', async () => { unwrap(await supaSavePreferences(browserDb(), preferences)) }, t('saved'))
  const startPasswordMail = () => save('password', async () => { unwrap(await supaSendRecovery(browserDb(), settings.account.email)) }, t('security.mailSent', { email: settings.account.email }))
  const startCloseOthers = () => save('others', async () => { unwrap(await supaCloseOthers(browserDb())) }, t('security.closedOthers'))
  return { settings, isSaving: isBusy('settings'), isBusy, startAccount, startContact, startPreferences, startPasswordMail, startCloseOthers }
}
