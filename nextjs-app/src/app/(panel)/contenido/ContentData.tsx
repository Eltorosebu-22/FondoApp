import { panelContext } from '@/packages/supabase/server'
import { supaReadContent } from '@/packages/supabase/services/apiContent'
import { LoadError } from '@/packages/ui/LoadError'
import { ContentClient } from './ContentClient'

export const ContentData = async () => {
  const { db, tenantId } = await panelContext()
  const { data } = await supaReadContent(db, tenantId)
  return data ? <ContentClient initial={data} /> : <LoadError />
}
