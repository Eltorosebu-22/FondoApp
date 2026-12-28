import { panelContext } from '@/packages/supabase/server'
import { supaReadRoster } from '@/packages/supabase/services/apiRoster'
import { LoadError } from '@/packages/ui/LoadError'
import { AthletesClient } from './AthletesClient'

export const AthletesData = async () => {
  const { db, tenantId, timezone } = await panelContext()
  const { data } = await supaReadRoster(db, tenantId, timezone)
  return data ? <AthletesClient initial={data} /> : <LoadError />
}
