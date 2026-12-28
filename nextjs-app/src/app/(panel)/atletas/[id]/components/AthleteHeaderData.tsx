import { panelContext } from '@/packages/supabase/server'
import { supaReadAthlete } from '@/packages/supabase/services/apiDelivery'
import { AthleteHeader } from './AthleteHeader'
import { AthleteMissing } from './AthleteMissing'

export const AthleteHeaderData = async ({ params }: { params: Promise<{ id: string }> }) => {
  const [{ id }, { db, tenantId, today }] = await Promise.all([params, panelContext()])
  const { data } = await supaReadAthlete(db, tenantId, id, today)
  return data ? <AthleteHeader initial={data} /> : <AthleteMissing />
}
