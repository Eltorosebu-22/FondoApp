import type { AdminCoachInterface } from '@/packages/types/AdminInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'
import { toForm } from './apiProfile'

// Solo un admin con dos pasos ve todas las filas; a cualquier otro RLS le devuelve las suyas.
export const supaReadCoaches = async (db: Db): Promise<Result<AdminCoachInterface[]>> => {
  const c = db.schema('coaching')
  const [profiles, requests, certifications] = await Promise.all([
    run(c.from('coach_profiles').select('*').order('updated_at', { ascending: false }).limit(1000)),
    run(c.from('listing_requests').select('tenant_id, created_at').eq('status', 'pending').order('created_at')),
    run(c.from('certifications').select('id, tenant_id, name, issuer, year').limit(5000)),
  ])
  if (profiles.error) return profiles
  if (requests.error) return requests
  if (certifications.error) return certifications
  const asked = new Map(requests.data.map((r) => [r.tenant_id, r.created_at]))
  return {
    data: profiles.data.map((p) => ({
      tenantId: p.tenant_id, form: toForm(p), photoAt: p.photo_updated_at, isListed: p.listing_status === 'listed', isVerified: p.verified_at !== null, hasPlan: p.has_plan, askedAt: asked.get(p.tenant_id) ?? null,
      certifications: certifications.data.filter((x) => x.tenant_id === p.tenant_id).map((x) => ({ id: x.id, name: x.name, issuer: x.issuer ?? '', year: x.year, hasFile: true })),
    })),
    error: null,
  }
}
export const supaListCoach = (db: Db, tenantId: string, listed: boolean) => run(db.schema('coaching').rpc(listed ? 'list_coach' : 'unlist_coach', { p_tenant_id: tenantId }))
export const supaRejectListing = (db: Db, tenantId: string, reason: string) => run(db.schema('coaching').rpc('reject_listing', { p_tenant_id: tenantId, p_reason: reason }))
export const supaVerifyCoach = (db: Db, tenantId: string, verified: boolean) => run(db.schema('coaching').rpc('verify_coach', { p_tenant_id: tenantId, p_verified: verified }))
