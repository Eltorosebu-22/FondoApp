import { panelContext } from '@/packages/supabase/server'
import { supaReadCatalog } from '@/packages/supabase/services/apiCatalog'
import { supaReadLimits } from '@/packages/supabase/services/apiSession'
import { supaReadWorkouts } from '@/packages/supabase/services/apiWorkouts'
import { LoadError } from '@/packages/ui/LoadError'
import { AiWorkoutClient } from './AiWorkoutClient'

export const AiWorkoutData = async () => {
  const { db, tenantId, units } = await panelContext()
  const [catalog, limits, workouts] = await Promise.all([supaReadCatalog(db, tenantId), supaReadLimits(db, tenantId), supaReadWorkouts(db, tenantId)])
  if (catalog.error || limits.error || workouts.error) return <LoadError />
  const max = limits.data.maxWorkouts
  // Se revisa antes de usar la IA: un borrador que no cabe en el plan gastaría un uso.
  const hasRoom = limits.data.hasPlan && (max === null || workouts.data.filter((w) => !w.deleted).length < max)
  return <AiWorkoutClient hasRoom={hasRoom} weightUnit={units.weight} types={catalog.data.disciplines.filter((d) => d.inUse)} names={Object.fromEntries(catalog.data.exercises.map((e) => [e.id, e.name]))} />
}
