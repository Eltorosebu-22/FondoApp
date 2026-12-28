import type { Tables } from '@/packages/types/database'
import type { CertificationInterface, Modality, ProfileFormInterface, ProfilePageInterface } from '@/packages/types/ProfileInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'
import { SUPABASE_URL } from '../env'

export const photoUrl = (tenantId: string, at: string) => `${SUPABASE_URL}/storage/v1/object/public/coach-photos/${tenantId}/photo?v=${Date.parse(at)}`
export const toForm = (p: Tables<{ schema: 'coaching' }, 'coach_profiles'>): ProfileFormInterface => ({
  brand: p.brand_name ?? '', slug: p.slug ?? '', bio: p.bio ?? '', specialties: p.specialties, years: p.years_experience, city: p.city ?? '', modality: (p.modality ?? '') as Modality,
  education: p.education ?? '', methodology: p.methodology ?? '', sports: p.sports_experience ?? '',
  instagram: (p.social_links as Record<string, string>).instagram?.replace(/^https:\/\/(www\.)?instagram\.com\//, '').replace(/\/$/, '') ?? '',
})
export const supaReadCertifications = async (db: Db, tenantId: string): Promise<Result<CertificationInterface[]>> => {
  const [list, files] = await Promise.all([
    run(db.schema('coaching').from('certifications').select('id, name, issuer, year').eq('tenant_id', tenantId).order('created_at')),
    run(db.storage.from('coach-certificates').list(tenantId)),
  ])
  if (list.error) return list
  const saved = new Set(files.data?.map((f) => f.name))
  return { data: list.data.map((c) => ({ id: c.id, name: c.name, issuer: c.issuer ?? '', year: c.year, hasFile: saved.has(c.id) })), error: null }
}
export const supaReadProfile = async (db: Db, tenantId: string): Promise<Result<ProfilePageInterface>> => {
  const c = db.schema('coaching')
  const [profile, request, certifications] = await Promise.all([
    run(c.from('coach_profiles').select('*').eq('tenant_id', tenantId).single()),
    run(c.from('listing_requests').select('status, reason').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(1).maybeSingle()),
    supaReadCertifications(db, tenantId),
  ])
  if (profile.error) return profile
  if (certifications.error) return certifications
  const p = profile.data
  return {
    data: {
      tenantId, form: toForm(p), links: p.social_links as Record<string, string>, isListed: p.listing_status === 'listed', isVerified: p.verified_at !== null, hasPlan: p.has_plan, photoAt: p.photo_updated_at,
      request: (request.data as ProfilePageInterface['request']) ?? null, certifications: certifications.data,
    },
    error: null,
  }
}
export const supaSaveProfile = (db: Db, f: ProfileFormInterface, links: Record<string, string>) => {
  const others = Object.fromEntries(Object.entries(links).filter(([key]) => key !== 'instagram'))
  const user = f.instagram.trim().replace(/^@/, '')
  return run(db.schema('coaching').rpc('update_my_coach_profile', {
    p_brand_name: f.brand, p_slug: f.slug, p_bio: f.bio, p_specialties: f.specialties, ...(f.years !== null ? { p_years_experience: f.years } : {}), p_city: f.city, p_modality: f.modality,
    p_education: f.education, p_methodology: f.methodology, p_sports_experience: f.sports, p_social_links: { ...others, ...(user ? { instagram: `https://instagram.com/${user}` } : {}) },
  }))
}
export const supaRequestListing = (db: Db) => run(db.schema('coaching').rpc('request_listing'))
export const supaUploadPhoto = async (db: Db, tenantId: string, file: File) => {
  const upload = await run(db.storage.from('coach-photos').upload(`${tenantId}/photo`, file, { upsert: true, contentType: file.type }))
  return upload.error ? upload : run(db.schema('coaching').rpc('set_my_photo', { p_has_photo: true }))
}
export const supaRemovePhoto = async (db: Db, tenantId: string) => {
  const removed = await run(db.storage.from('coach-photos').remove([`${tenantId}/photo`]))
  return removed.error ? removed : run(db.schema('coaching').rpc('set_my_photo', { p_has_photo: false }))
}
// Primero la fila: la base solo deja subir el archivo de una certificación que ya existe.
export const supaSaveCertification = async (db: Db, tenantId: string, c: CertificationInterface, file: File | null) => {
  const saved = await run(db.schema('coaching').rpc('save_certification', { p_id: c.id, p_name: c.name, ...(c.issuer.trim() ? { p_issuer: c.issuer } : {}), ...(c.year ? { p_year: c.year } : {}) }))
  if (saved.error || !file) return saved
  const upload = await run(db.storage.from('coach-certificates').upload(`${tenantId}/${c.id}`, file, { upsert: true, contentType: file.type }))
  return upload.error ? { data: null, error: upload.error } : saved
}
export const supaDeleteCertification = async (db: Db, tenantId: string, c: CertificationInterface) => {
  if (c.hasFile) {
    const removed = await run(db.storage.from('coach-certificates').remove([`${tenantId}/${c.id}`]))
    if (removed.error) return { data: null, error: removed.error }
  }
  return run(db.schema('coaching').rpc('delete_certification', { p_id: c.id }))
}
export const supaCertificateLink = async (db: Db, tenantId: string, id: string): Promise<Result<string>> => {
  const { data, error } = await run(db.storage.from('coach-certificates').createSignedUrl(`${tenantId}/${id}`, 60))
  return error ? { data: null, error } : { data: data.signedUrl, error: null }
}
