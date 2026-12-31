import type { AppError } from './result'

export type ErrorKey = 'network' | 'generic' | 'forbidden' | 'conflict'

// Errores que la base escribe para la persona, en español.
const WRITTEN_BY_US = ['54000', '22023', 'P0002', '23505', 'PT409', 'PT402']

export const describeError = (error: unknown): { text: string } | { key: ErrorKey } => {
  const { code = '', message = '' } = (error ?? {}) as Partial<AppError>
  if (code === 'network' || /Failed to fetch|NetworkError|Load failed/.test(message)) return { key: 'network' }
  if (code === '42501') return { key: 'forbidden' }
  // Un texto en inglés viene de Postgres, no de nosotros.
  if (WRITTEN_BY_US.includes(code) && message && !/violates|constraint|invalid input|duplicate key/i.test(message)) return { text: message }
  if (code === 'PT409') return { key: 'conflict' }
  return { key: 'generic' }
}
