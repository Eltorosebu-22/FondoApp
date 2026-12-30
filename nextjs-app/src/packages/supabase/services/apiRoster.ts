import type { AttentionInterface, RosterInterface } from '@/packages/types/RosterInterface'
import { addDays, dayOf, mondayOf } from '@/packages/utils/dates'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'
import { supaReadDisciplines } from './apiCatalog'

export type AnalysisAthlete = {
  athlete_user_id: string
  assigned: number
  completed: number
  effort: number | null
  last_done: string | null
  attention: AttentionInterface[]
}

const mostUsed = (codes: string[]): string | null =>
  [...new Set(codes)].map((d) => ({ d, n: codes.filter((c) => c === d).length })).filter((x) => x.n).sort((a, b) => b.n - a.n)[0]?.d ?? null

export const supaReadRoster = async (db: Db, tenantId: string, timezone: string): Promise<Result<RosterInterface>> => {
  const today = dayOf(new Date(), timezone)
  const monday = mondayOf(today)
  const roster = db.schema('roster')
  const [people, relations, analysis, week, requesters, requests, codes, seats, recent, types] = await Promise.all([
    run(db.schema('identity').rpc('list_my_athletes')),
    run(roster.from('coaching_relationships').select('id, athlete_user_id, status').eq('tenant_id', tenantId).in('status', ['active', 'frozen'])),
    run(db.schema('delivery').rpc('get_analysis', { p_weeks: 4 })),
    run(db.schema('delivery').from('assignments').select('athlete_user_id, status').eq('tenant_id', tenantId)
      .neq('status', 'cancelled').gte('scheduled_date', monday).lte('scheduled_date', addDays(monday, 6)).limit(2000)),
    run(db.schema('identity').rpc('list_my_requesters')),
    run(roster.from('coaching_requests').select('id, athlete_user_id, message').eq('tenant_id', tenantId).eq('status', 'pending').order('created_at')),
    run(roster.from('invite_codes').select('id, code, label, expires_at').eq('tenant_id', tenantId).is('used_at', null).is('revoked_at', null)
      .gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false })),
    run(roster.from('entitlements').select('max_athletes, choice_until, grace_until').eq('tenant_id', tenantId).maybeSingle()),
    run(db.schema('delivery').from('assignments').select('athlete_user_id, discipline_code').eq('tenant_id', tenantId).neq('status', 'cancelled')
      .gte('scheduled_date', addDays(monday, -21)).order('scheduled_date', { ascending: false }).limit(1000)),
    supaReadDisciplines(db, tenantId),
  ])
  for (const part of [people, relations, requests, codes]) if (part.error) return part

  const typeName = new Map((types.data ?? []).map((d) => [d.code, d.name]))
  const stats = new Map(((analysis.data as { athletes?: AnalysisAthlete[] } | null)?.athletes ?? []).map((a) => [a.athlete_user_id, a]))
  const names = new Map((people.data ?? []).map((p) => [p.user_id, p]))
  const asked = new Map((requesters.data ?? []).map((p) => [p.user_id, p.full_name]))
  return {
    data: {
      today,
      athletes: (relations.data ?? []).map((relation) => {
        const id = relation.athlete_user_id
        const stat = stats.get(id)
        const mine = (week.data ?? []).filter((a) => a.athlete_user_id === id)
        return {
          userId: id,
          relationshipId: relation.id,
          name: names.get(id)?.full_name ?? '',
          whatsapp: names.get(id)?.contact_whatsapp ?? null,
          discipline: typeName.get(mostUsed((recent.data ?? []).filter((a) => a.athlete_user_id === id).map((a) => a.discipline_code)) ?? '') ?? null,
          status: relation.status as 'active' | 'frozen',
          assigned: stat?.assigned ?? 0,
          completed: stat?.completed ?? 0,
          effort: stat?.effort ?? null,
          lastDone: stat?.last_done ?? null,
          weekDone: mine.filter((a) => a.status === 'completed').length,
          weekTotal: mine.length,
          attention: stat?.attention ?? [],
        }
      }).sort((a, b) => a.name.localeCompare(b.name, 'es')),
      requests: (requests.data ?? []).map((r) => ({ id: r.id, userId: r.athlete_user_id, name: asked.get(r.athlete_user_id) ?? '', message: r.message })),
      codes: (codes.data ?? []).map((c) => ({ id: c.id, code: c.code, label: c.label, expiresAt: c.expires_at })),
      seats: { max: seats.data?.max_athletes ?? 0, choiceUntil: seats.data?.choice_until ?? null, graceUntil: seats.data?.grace_until ?? null },
    },
    error: null,
  }
}

export const supaCreateInviteCode = (db: Db, label: string) =>
  run(db.schema('roster').rpc('create_invite_code', label ? { p_label: label } : {}))
export const supaRevokeInviteCode = (db: Db, id: string) => run(db.schema('roster').rpc('revoke_invite_code', { p_invite_code_id: id }))
export const supaDecideRequest = (db: Db, id: string, accept: boolean) =>
  run(db.schema('roster').rpc(accept ? 'accept_coaching_request' : 'decline_coaching_request', { p_request_id: id }))
export const supaChooseAthletes = (db: Db, ids: string[]) => run(db.schema('roster').rpc('choose_active_athletes', { p_athlete_user_ids: ids }))
export const supaEndRelationship = (db: Db, id: string) => run(db.schema('roster').rpc('end_relationship', { p_relationship_id: id }))
export const supaUnfreezeAthlete = (db: Db, userId: string) => run(db.schema('roster').rpc('unfreeze_athlete', { p_athlete_user_id: userId }))
export const supaReadActiveAthletes = async (db: Db): Promise<Result<{ id: string; name: string }[]>> => {
  const { data, error } = await run(db.schema('identity').rpc('list_my_athletes'))
  if (error) return { data: null, error }
  return { data: data.filter((p) => p.status === 'active').map((p) => ({ id: p.user_id, name: p.full_name })).sort((a, b) => a.name.localeCompare(b.name, 'es')), error: null }
}
