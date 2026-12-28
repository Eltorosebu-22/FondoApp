import { panelContext } from '@/packages/supabase/server'
import { supaReadBooking } from '@/packages/supabase/services/apiAppointments'
import { LoadError } from '@/packages/ui/LoadError'
import { PlacesClient } from './PlacesClient'

export const PlacesData = async () => {
  const { db, tenantId, today } = await panelContext()
  const { data } = await supaReadBooking(db, tenantId, today)
  return data ? <PlacesClient initial={data} /> : <LoadError />
}
