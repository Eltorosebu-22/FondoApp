import { panelContext } from '@/packages/supabase/server'
import { supaReadProfile } from '@/packages/supabase/services/apiProfile'
import { LoadError } from '@/packages/ui/LoadError'
import { ProfileClient } from './ProfileClient'

export const ProfileData = async () => {
  const { db, tenantId } = await panelContext()
  const { data } = await supaReadProfile(db, tenantId)
  return data ? <ProfileClient initial={data} /> : <LoadError />
}
