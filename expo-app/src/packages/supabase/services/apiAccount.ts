import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { ConsentInterface } from '@/packages/types/TrainingInterface'
import { TERMS_VERSION } from '@/packages/constants/legal'
import { run, type Result } from '@/packages/utils/result'
import { db } from '../client'

export interface ProfilePatch { name?: string; whatsapp?: string; units?: Partial<UnitsInterface> }

// Lo que no se manda se queda como estaba. WhatsApp vacío lo quita.
export const supaUpdateProfile = ({ name, whatsapp, units }: ProfilePatch) => run(db.schema('identity').rpc('update_my_profile', {
  p_full_name: name, p_contact_whatsapp: whatsapp, p_weight_unit: units?.weight, p_distance_unit: units?.distance, p_week_start: units?.weekStart,
}))
export const supaSetConsent = async ({ id, granted }: ConsentInterface): Promise<Result<unknown>> => {
  // Sin una sesión vigente se mandaría como anónimo y parecería un rechazo.
  const { data } = await db.auth.getSession()
  if (!data.session) return { data: null, error: { code: 'network', message: '' } }
  return run(db.schema('delivery').rpc('set_sensitive_consent', { p_id: id, p_granted: granted, p_text_version: TERMS_VERSION }))
}
export const supaCloseAccount = () => run(db.schema('identity').rpc('close_my_account'))
export const supaReopenAccount = () => run(db.schema('identity').rpc('reopen_my_account'))
export const supaLeaveCoach = async (userId: string, tenantId: string): Promise<Result<unknown>> => {
  const roster = db.schema('roster')
  const { data, error } = await run(roster.from('coaching_relationships').select('id').eq('athlete_user_id', userId).eq('tenant_id', tenantId).neq('status', 'ended').maybeSingle())
  if (error) return { data: null, error }
  return data ? run(roster.rpc('end_relationship', { p_relationship_id: data.id })) : { data: null, error: null }
}
