import { texts } from '@/packages/i18n/server'
import { supaReadCatalog } from '@/packages/supabase/services/apiCatalog'
import { supaReadActiveAthletes } from '@/packages/supabase/services/apiRoster'
import { supaReadAssigned, supaReadWorkout } from '@/packages/supabase/services/apiWorkouts'
import { panelContext } from '@/packages/supabase/server'
import { ButtonLink } from '@/packages/ui/Button'
import { EmptyState } from '@/packages/ui/Layout'
import { LoadError } from '@/packages/ui/LoadError'
import { BuilderClient } from './BuilderClient'

export const BuilderData = async ({ mode, id: pending }: { mode: 'workout' | 'assignment'; id: Promise<string> }) => {
  const [id, { db, tenantId, units, timezone }] = await Promise.all([pending, panelContext()])
  const [builder, catalog, athletes] = await Promise.all([(mode === 'workout' ? supaReadWorkout : supaReadAssigned)(db, tenantId, id), supaReadCatalog(db, tenantId), mode === 'workout' ? supaReadActiveAthletes(db) : null])
  if (builder.error || catalog.error) return <LoadError />
  const t = texts('builder')
  if (!builder.data) return <EmptyState title={t(mode === 'workout' ? 'missing' : 'missingAssigned')} action={<ButtonLink href={mode === 'workout' ? '/rutinas' : '/calendario'}>{t('back')}</ButtonLink>} />
  return <BuilderClient key={id} initial={builder.data} catalog={catalog.data} units={units} timezone={timezone} athletes={athletes?.data ?? []} />
}
