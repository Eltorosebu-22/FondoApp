import { panelContext } from '@/packages/supabase/server'
import { supaReadBooking } from '@/packages/supabase/services/apiAppointments'
import { LoadError } from '@/packages/ui/LoadError'
import { TypesClient } from './TypesClient'

export const TypesData = async () => {
  const { db, tenantId, today } = await panelContext()
  const { data } = await supaReadBooking(db, tenantId, today)
  return data ? <TypesClient initial={data} /> : <LoadError />
}
