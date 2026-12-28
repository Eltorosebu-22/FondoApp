import { panelContext } from '@/packages/supabase/server'
import { supaReadNotices } from '@/packages/supabase/services/apiNotices'
import { LoadError } from '@/packages/ui/LoadError'
import { NoticesClient } from './NoticesClient'

export const NoticesData = async () => {
  const { db, userId, today, timezone } = await panelContext()
  const { data } = await supaReadNotices(db, userId)
  return data ? <NoticesClient initial={{ list: data, today, timezone }} /> : <LoadError />
}
