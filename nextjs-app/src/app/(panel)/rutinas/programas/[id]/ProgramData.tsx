import { texts } from '@/packages/i18n/server'
import { panelContext } from '@/packages/supabase/server'
import { supaReadCatalog } from '@/packages/supabase/services/apiCatalog'
import { supaReadFollowers } from '@/packages/supabase/services/apiEnrollments'
import { supaReadProgram } from '@/packages/supabase/services/apiPrograms'
import { supaReadWorkouts } from '@/packages/supabase/services/apiWorkouts'
import { ButtonLink } from '@/packages/ui/Button'
import { EmptyState } from '@/packages/ui/Layout'
import { LoadError } from '@/packages/ui/LoadError'
import { ProgramClient } from './ProgramClient'

export const ProgramData = async ({ id: pending }: { id: Promise<string> }) => {
  const [id, { db, tenantId, today }] = await Promise.all([pending, panelContext()])
  const [program, workouts, catalog, followers] = await Promise.all([supaReadProgram(db, id), supaReadWorkouts(db, tenantId), supaReadCatalog(db, tenantId), supaReadFollowers(db, tenantId, id, today)])
  if (program.error || workouts.error || catalog.error || (program.data && followers.error)) return <LoadError />
  const t = texts('programs')
  if (!program.data) return <EmptyState title={t('missing')} action={<ButtonLink href="/rutinas/programas">{t('back')}</ButtonLink>} />
  const templates = workouts.data.filter((w) => !w.deleted && !w.isEmpty).map((w) => ({ id: w.id, title: w.title, minutes: w.minutes, discipline: w.discipline }))
  return <ProgramClient key={id} initial={program.data} today={today} followers={followers.data ?? []} templates={templates} discipline={catalog.data.disciplines.find((d) => d.inUse)?.code ?? 'strength'} />
}
