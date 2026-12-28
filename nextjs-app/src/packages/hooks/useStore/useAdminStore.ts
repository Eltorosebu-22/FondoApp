import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaListCoach, supaRejectListing, supaVerifyCoach } from '@/packages/supabase/services/apiAdmin'
import { supaCertificateLink } from '@/packages/supabase/services/apiProfile'
import { adminSlice } from '@/packages/store/slices/admin.slice'
import type { AdminInterface } from '@/packages/types/AdminInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useAdminStore = (initial: AdminInterface) => {
  const t = useTranslations('admin')
  const { data, save, isBusy } = useSection(adminSlice, (s) => s.admin.data, initial)
  const startList = (tenantId: string, listed: boolean) => save('list', async () => { unwrap(await supaListCoach(browserDb(), tenantId, listed)) }, t(listed ? 'approved' : 'hidden'))
  const startReject = (tenantId: string, reason: string) => save('list', async () => { unwrap(await supaRejectListing(browserDb(), tenantId, reason)) }, t('rejected'))
  const startVerify = (tenantId: string, verified: boolean) => save('verify', async () => { unwrap(await supaVerifyCoach(browserDb(), tenantId, verified)) }, t(verified ? 'verifiedOn' : 'verifiedOff'))
  // Se abre la pestaña antes de pedir el enlace: después, el navegador la bloquearía.
  const startOpenFile = (tenantId: string, id: string) => {
    const tab = window.open('', '_blank')
    return save('file', async () => {
      const link = await supaCertificateLink(browserDb(), tenantId, id)
      if (link.error) { tab?.close(); throw { code: 'P0002', message: t('noFile') } }
      if (tab) { tab.opener = null; tab.location.href = link.data }
    })
  }
  return { ...data, isBusy, startList, startReject, startVerify, startOpenFile }
}
