'use client'

import { useSessionHydration } from '@/packages/hooks/useStore/useSessionStore'
import type { SessionInterface } from '@/packages/types/SessionInterface'

export const SessionHydrator = ({ session }: { session: SessionInterface }) => {
  useSessionHydration(session)
  return null
}
