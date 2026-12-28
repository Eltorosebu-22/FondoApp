export type Modality = '' | 'in_person' | 'online' | 'hybrid'
export interface CertificationInterface { id: string; name: string; issuer: string; year: number | null; hasFile: boolean }
export interface ProfileFormInterface { brand: string; slug: string; bio: string; specialties: string[]; years: number | null; city: string; modality: Modality; education: string; methodology: string; sports: string; instagram: string }
export interface ProfilePageInterface {
  tenantId: string; form: ProfileFormInterface; links: Record<string, string>; isListed: boolean; isVerified: boolean; hasPlan: boolean; photoAt: string | null
  request: { status: 'pending' | 'approved' | 'rejected'; reason: string | null } | null; certifications: CertificationInterface[]
}
