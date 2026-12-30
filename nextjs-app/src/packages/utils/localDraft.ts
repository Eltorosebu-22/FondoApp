import type { DraftInterface } from '@/packages/types/WorkoutInterface'

// Copia en este equipo de lo que aún no llega a la base: sin señal, o si se cierra la pestaña antes de guardar.
const PREFIX = 'borrador:'
export interface LocalDraft { token: string; draftToken: string | null; draft: DraftInterface }

export const readLocalDraft = (id: string): LocalDraft | null => {
  try { return JSON.parse(localStorage.getItem(PREFIX + id) ?? 'null') as LocalDraft | null } catch { return null }
}
// Sin permiso o sin espacio en el navegador, el borrador de la base sigue funcionando.
export const writeLocalDraft = (id: string, value: LocalDraft) => { try { localStorage.setItem(PREFIX + id, JSON.stringify(value)) } catch { /* ver arriba */ } }
export const clearLocalDraft = (id: string) => { try { localStorage.removeItem(PREFIX + id) } catch { /* ver arriba */ } }
export const clearLocalDrafts = () => {
  try { Object.keys(localStorage).filter((key) => key.startsWith(PREFIX)).forEach((key) => localStorage.removeItem(key)) } catch { /* ver arriba */ }
}

const sorted = (value: unknown): unknown => Array.isArray(value) ? value.map(sorted)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : value
// La base regresa las llaves en otro orden.
export const isSameDraft = (a: DraftInterface | null, b: DraftInterface | null) => a === b || JSON.stringify(sorted(a)) === JSON.stringify(sorted(b))
