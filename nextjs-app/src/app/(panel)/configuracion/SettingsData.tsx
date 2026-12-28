import { panelContext } from '@/packages/supabase/server'
import { supaReadSettings } from '@/packages/supabase/services/apiSettings'
import { LoadError } from '@/packages/ui/LoadError'
import { SettingsClient } from './SettingsClient'
import { SECTIONS, type Section } from './sections/list'

export const SettingsData = async ({ section }: { section: Promise<string | string[] | undefined> }) => {
  const [asked, { db, userId, tenantId, email, isAdmin }] = await Promise.all([section, panelContext()])
  const { data } = await supaReadSettings(db, userId, tenantId, email)
  const current = SECTIONS.includes(asked as Section) ? (asked as Section) : 'cuenta'
  return data ? <SettingsClient key={current} initial={data} section={current} isAdmin={isAdmin} /> : <LoadError />
}
