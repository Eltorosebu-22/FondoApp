import { panelContext } from '@/packages/supabase/server'
import { supaReadCatalog } from '@/packages/supabase/services/apiCatalog'
import { LoadError } from '@/packages/ui/LoadError'
import { ExercisesClient } from './ExercisesClient'

export const ExercisesData = async () => {
  const { db, tenantId } = await panelContext()
  const { data } = await supaReadCatalog(db, tenantId)
  return data ? <ExercisesClient initial={data} /> : <LoadError />
}
