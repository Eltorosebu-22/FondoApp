import { panelContext } from '@/packages/supabase/server'
import { supaReadHome } from '@/packages/supabase/services/apiHome'
import { supaReadRoster } from '@/packages/supabase/services/apiRoster'
import { LoadError } from '@/packages/ui/LoadError'
import { HomeClient } from './HomeClient'

export const HomeData = async () => {
  const { db, userId, tenantId, timezone } = await panelContext()
  const [home, roster] = await Promise.all([supaReadHome(db, userId, tenantId, timezone), supaReadRoster(db, tenantId, timezone)])
  if (home.error || roster.error) return <LoadError />
  return <HomeClient home={home.data} initialRoster={roster.data} />
}
