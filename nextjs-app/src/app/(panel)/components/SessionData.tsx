import { panelContext } from '@/packages/supabase/server'
import { supaReadSession } from '@/packages/supabase/services/apiSession'
import { SessionHydrator } from './SessionHydrator'

export const SessionData = async () => {
  const { db, name, userId, tenantId, brand, timezone, units } = await panelContext()
  return name === null ? null : <SessionHydrator session={await supaReadSession(db, { userId, tenantId, name, brand, timezone, units })} />
}
