export const initials = (name: string): string =>
  name.trim().split(/\s+/).map((word) => word[0] ?? '').slice(0, 2).join('').toUpperCase() || '?'
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] || ''
export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export const matches = (text: string, query: string): boolean => plain(text).includes(plain(query.trim()))
export const percent = (part: number, total: number): number => (total ? Math.round((part / total) * 100) : 0)
export const money = (cents: number): string =>
  `MX$${(cents / 100).toLocaleString('es-MX', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`
export const slugOf = (name: string): string => plain(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50).replace(/-$/, '')
