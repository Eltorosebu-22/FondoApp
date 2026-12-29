import { redirect } from 'next/navigation'
import { panelContext } from '@/packages/supabase/server'
import { supaReadBilling } from '@/packages/supabase/services/apiBilling'
import { LoadError } from '@/packages/ui/LoadError'
import { DoneClient } from './DoneClient'

export const DoneData = async ({ searchParams }: Pick<PageProps<'/plan/listo'>, 'searchParams'>) => {
  const [{ db, tenantId, timezone }, { pago, antes }] = await Promise.all([panelContext(), searchParams])
  if (!pago) redirect('/plan')
  const { data } = await supaReadBilling(db, tenantId, timezone)
  return data ? <DoneClient initial={data} before={typeof antes === 'string' ? antes : null} /> : <LoadError />
}
