import { panelContext } from '@/packages/supabase/server'
import { supaReadCatalog } from '@/packages/supabase/services/apiCatalog'
import { supaReadLimits } from '@/packages/supabase/services/apiSession'
import { supaReadWorkouts } from '@/packages/supabase/services/apiWorkouts'
import { LoadError } from '@/packages/ui/LoadError'
import { WorkoutsClient } from './WorkoutsClient'

export const WorkoutsData = async () => {
  const { db, tenantId } = await panelContext()
  const [workouts, catalog, limits] = await Promise.all([supaReadWorkouts(db, tenantId), supaReadCatalog(db, tenantId), supaReadLimits(db, tenantId)])
  if (workouts.error || catalog.error || limits.error) return <LoadError />
  return <WorkoutsClient initial={{ workouts: workouts.data, disciplines: catalog.data.disciplines, exerciseNames: Object.fromEntries(catalog.data.exercises.map((e) => [e.id, e.name])), max: limits.data.maxWorkouts, canCreate: limits.data.hasPlan }} />
}
