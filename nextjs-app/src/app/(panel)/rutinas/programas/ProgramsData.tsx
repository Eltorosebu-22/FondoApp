import { panelContext } from '@/packages/supabase/server'
import { supaReadPrograms } from '@/packages/supabase/services/apiPrograms'
import { supaReadLimits } from '@/packages/supabase/services/apiSession'
import { LoadError } from '@/packages/ui/LoadError'
import { ProgramsClient } from './ProgramsClient'

export const ProgramsData = async () => {
  const { db, tenantId } = await panelContext()
  const [programs, limits] = await Promise.all([supaReadPrograms(db, tenantId), supaReadLimits(db, tenantId)])
  if (programs.error || limits.error) return <LoadError />
  return <ProgramsClient initial={{ programs: programs.data, hasPlan: limits.data.hasPlan }} />
}
