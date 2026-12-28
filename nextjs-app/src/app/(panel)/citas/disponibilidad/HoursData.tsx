import { panelContext } from '@/packages/supabase/server'
import { supaReadBooking } from '@/packages/supabase/services/apiAppointments'
import { LoadError } from '@/packages/ui/LoadError'
import { HoursClient } from './HoursClient'

export const HoursData = async () => {
  const { db, tenantId, today } = await panelContext()
  const { data } = await supaReadBooking(db, tenantId, today)
  return data ? <HoursClient initial={data} /> : <LoadError />
}
