import { redirect } from 'next/navigation'
import { panelContext } from '@/packages/supabase/server'
import { supaQuote, supaReadBilling } from '@/packages/supabase/services/apiBilling'
import { LoadError } from '@/packages/ui/LoadError'
import { openSubscription } from '@/packages/utils/billing'
import { PayClient } from './PayClient'

export const PayData = async ({ searchParams }: Pick<PageProps<'/plan/pagar'>, 'searchParams'>) => {
  const [{ db, tenantId, timezone }, asked] = await Promise.all([panelContext(), searchParams])
  const { data } = await supaReadBilling(db, tenantId, timezone)
  if (!data) return <LoadError />
  // Quien ya tiene suscripción cambia de plan en la otra pantalla: aquí solo se contrata.
  const plan = data.plans.find((p) => p.code === asked.plan)
  if (!plan || openSubscription(data) || data.subscription?.isDisputed) redirect('/plan')
  const quote = await supaQuote(db, plan.code, asked.cada === 'year' ? 'year' : 'month', '')
  return quote.data ? <PayClient initial={data} initialQuote={quote.data} /> : <LoadError />
}
