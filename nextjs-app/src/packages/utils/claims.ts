import { jwtDecode } from 'jwt-decode'

export type Claims = { userId: string; email: string; roles: string[]; tenantId: string | null; aal: string }

type Raw = { sub: string; email?: string; roles?: string[]; tenant_id?: string | null; aal?: string }
export const toClaims = (raw: Raw): Claims => ({ userId: raw.sub, email: raw.email ?? '', roles: raw.roles ?? [], tenantId: raw.tenant_id ?? null, aal: raw.aal ?? 'aal1' })

// Solo para el navegador: no comprueba la firma. En el servidor se usa verifiedClaims.
export const readClaims = (token?: string): Claims | null => {
  if (!token) return null
  try {
    return toClaims(jwtDecode<Raw>(token))
  } catch {
    return null
  }
}
