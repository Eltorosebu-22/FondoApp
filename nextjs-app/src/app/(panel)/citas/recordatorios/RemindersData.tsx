import { panelContext } from '@/packages/supabase/server'
import { supaReadNoticeSettings } from '@/packages/supabase/services/apiNotices'
import { LoadError } from '@/packages/ui/LoadError'
import { RemindersClient } from './RemindersClient'

export const RemindersData = async () => {
  const { db, tenantId } = await panelContext()
  const { data } = await supaReadNoticeSettings(db, tenantId)
  return data ? <RemindersClient initial={data} /> : <LoadError />
}
