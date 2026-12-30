import { panelContext } from '@/packages/supabase/server'
import { supaReadEnrollments, supaReadProgramPlans } from '@/packages/supabase/services/apiEnrollments'
import { supaReadActiveAthletes } from '@/packages/supabase/services/apiRoster'
import { LoadError } from '@/packages/ui/LoadError'
import { EnrollmentsClient } from './EnrollmentsClient'

export const EnrollmentsData = async ({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) => {
  const [{ programa }, { db, tenantId, today }] = await Promise.all([searchParams, panelContext()])
  const [athletes, enrollments, programs] = await Promise.all([supaReadActiveAthletes(db), supaReadEnrollments(db, tenantId, today), supaReadProgramPlans(db, tenantId)])
  if (athletes.error || enrollments.error || programs.error) return <LoadError />
  const picked = typeof programa === 'string' ? programa : null
  return <EnrollmentsClient key={picked} picked={picked} initial={{ today, athletes: athletes.data, programs: programs.data, enrollments: enrollments.data }} />
}
