import { redirect } from 'next/navigation'
import { panelContext } from '@/packages/supabase/server'
import { supaReadBilling } from '@/packages/supabase/services/apiBilling'
import { LoadError } from '@/packages/ui/LoadError'
import { openSubscription } from '@/packages/utils/billing'
import { CardClient } from './CardClient'

export const CardData = async () => {
  const { db, tenantId, timezone } = await panelContext()
  const { data } = await supaReadBilling(db, tenantId, timezone)
  if (!data) return <LoadError />
  if (!openSubscription(data)) redirect('/plan')
  return <CardClient initial={data} />
}
