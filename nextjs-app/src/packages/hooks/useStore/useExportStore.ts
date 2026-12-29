import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaReadExport } from '@/packages/supabase/services/apiExport'
import { readClaims } from '@/packages/utils/claims'
import { dayOf } from '@/packages/utils/dates'
import { exportSheets } from '@/packages/utils/exporting'
import { unwrap } from '@/packages/utils/result'
import type { WeightUnit } from '@/packages/utils/workout'
import { downloadFile, writeXlsx } from '@/packages/utils/xlsx'
import { useAppStore } from './useAppStore'

export const useExportStore = (unit: WeightUnit) => {
  const t = useTranslations('settings.security.copy')
  const { attempt, notify, isBusy } = useAppStore()
  // El archivo se arma en el navegador: no se guarda ninguna copia en el servidor.
  const startExport = () => attempt('export', async () => {
    const db = browserDb()
    const { data } = await db.auth.getSession()
    const claims = readClaims(data.session?.access_token)
    if (!claims?.tenantId) throw { code: '42501' }
    const all = unwrap(await supaReadExport(db, claims.tenantId, claims.userId))
    downloadFile(writeXlsx(exportSheets(all, unit)), `afondo-mis-datos-${dayOf(new Date(), all.organization.timezone)}.xlsx`)
    notify(t('done'))
  })
  return { startExport, isExporting: isBusy('export') }
}
