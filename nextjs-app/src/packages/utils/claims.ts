import { jwtDecode } from 'jwt-decode'

export type Claims = { userId: string; email: string; roles: string[]; tenantId: string | null; aal: string }

// No verifica la firma: solo decide qué se muestra. Los datos los protege la base (ADR-008).
export const readClaims = (token?: string): Claims | null => {
  if (!token) return null
  try {
    const raw = jwtDecode<{ sub: string; email?: string; roles?: string[]; tenant_id?: string | null; aal?: string }>(token)
    return { userId: raw.sub, email: raw.email ?? '', roles: raw.roles ?? [], tenantId: raw.tenant_id ?? null, aal: raw.aal ?? 'aal1' }
  } catch {
    return null
  }
}
