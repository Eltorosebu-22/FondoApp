import { panelContext } from '@/packages/supabase/server'
import { supaReadSession } from '@/packages/supabase/services/apiSession'
import { SessionHydrator } from './SessionHydrator'

export const SessionData = async () => {
  const { db, userId, tenantId } = await panelContext()
  const { data } = await supaReadSession(db, userId, tenantId)
  return data && <SessionHydrator session={data} />
}
