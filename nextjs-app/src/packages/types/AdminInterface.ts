import type { CertificationInterface, ProfileFormInterface } from './ProfileInterface'

export interface AdminCoachInterface { tenantId: string; form: ProfileFormInterface; photoAt: string | null; isListed: boolean; isVerified: boolean; hasPlan: boolean; askedAt: string | null; certifications: CertificationInterface[] }
export interface AdminInterface { coaches: AdminCoachInterface[]; today: string }
