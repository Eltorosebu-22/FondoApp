import { panelContext } from '@/packages/supabase/server'
import { supaReadAgenda } from '@/packages/supabase/services/apiAppointments'
import { LoadError } from '@/packages/ui/LoadError'
import { isDay, weekOf } from '@/packages/utils/dates'
import { AgendaClient } from './AgendaClient'

export const AgendaData = async ({ week }: { week: Promise<string | string[] | undefined> }) => {
  const [asked, { db, tenantId, timezone, today, units }] = await Promise.all([week, panelContext()])
  const { data } = await supaReadAgenda(db, tenantId, timezone, weekOf(isDay(asked) ? asked : today, units.weekStart), today)
  return data ? <AgendaClient initial={data} /> : <LoadError />
}
