import { texts } from '@/packages/i18n/server'
import { supaReadCatalog } from '@/packages/supabase/services/apiCatalog'
import { supaReadProgramDay } from '@/packages/supabase/services/apiPrograms'
import { supaReadActiveAthletes } from '@/packages/supabase/services/apiRoster'
import { supaReadAssigned, supaReadWorkout } from '@/packages/supabase/services/apiWorkouts'
import { panelContext } from '@/packages/supabase/server'
import type { BuilderInterface } from '@/packages/types/WorkoutInterface'
import { ButtonLink } from '@/packages/ui/Button'
import { EmptyState } from '@/packages/ui/Layout'
import { LoadError } from '@/packages/ui/LoadError'
import { BuilderClient } from './BuilderClient'

const READ = { workout: supaReadWorkout, assignment: supaReadAssigned, program: supaReadProgramDay }
const BACK = { workout: '/rutinas', assignment: '/calendario', program: '/rutinas/programas' } as const

export const BuilderData = async ({ mode, id: pending }: { mode: BuilderInterface['mode']; id: Promise<string> }) => {
  const [id, { db, tenantId, units, timezone }] = await Promise.all([pending, panelContext()])
  const [builder, catalog, athletes] = await Promise.all([READ[mode](db, tenantId, id), supaReadCatalog(db, tenantId), mode !== 'assignment' ? supaReadActiveAthletes(db) : null])
  if (builder.error || catalog.error) return <LoadError />
  const t = texts('builder')
  if (!builder.data) return <EmptyState title={mode === 'program' ? texts('programs')('missingDay') : t(mode === 'workout' ? 'missing' : 'missingAssigned')} action={<ButtonLink href={BACK[mode]}>{t('back')}</ButtonLink>} />
  return <BuilderClient key={id} initial={builder.data} catalog={catalog.data} units={units} timezone={timezone} athletes={athletes?.data ?? []} />
}
