import { panelContext } from '@/packages/supabase/server'
import { supaReadFees } from '@/packages/supabase/services/apiFees'
import { LoadError } from '@/packages/ui/LoadError'
import { FeesClient } from './FeesClient'

export const FeesData = async () => {
  const { db, tenantId, today } = await panelContext()
  const { data } = await supaReadFees(db, tenantId, today)
  return data ? <FeesClient initial={data} /> : <LoadError />
}
