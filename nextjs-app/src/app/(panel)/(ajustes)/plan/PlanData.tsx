import { panelContext } from '@/packages/supabase/server'
import { supaReadBilling } from '@/packages/supabase/services/apiBilling'
import { LoadError } from '@/packages/ui/LoadError'
import { PlanClient } from './PlanClient'

export const PlanData = async () => {
  const { db, tenantId, timezone } = await panelContext()
  const { data } = await supaReadBilling(db, tenantId, timezone)
  return data ? <PlanClient initial={data} /> : <LoadError />
}
