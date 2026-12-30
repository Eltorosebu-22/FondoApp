import { panelContext } from '@/packages/supabase/server'
import { supaReadEnrollments } from '@/packages/supabase/services/apiEnrollments'
import { supaReadPrograms } from '@/packages/supabase/services/apiPrograms'
import { supaReadLimits } from '@/packages/supabase/services/apiSession'
import { LoadError } from '@/packages/ui/LoadError'
import { ProgramsClient } from './ProgramsClient'

export const ProgramsData = async () => {
  const { db, tenantId, today } = await panelContext()
  const [programs, limits, enrollments] = await Promise.all([supaReadPrograms(db, tenantId), supaReadLimits(db, tenantId), supaReadEnrollments(db, tenantId, today)])
  if (programs.error || limits.error || enrollments.error) return <LoadError />
  return <ProgramsClient initial={{ programs: programs.data.map((p) => ({ ...p, followers: enrollments.data.filter((e) => e.programId === p.id).length })), hasPlan: limits.data.hasPlan }} />
}
