'use client'

import { useFreshOnReturn } from '@/packages/hooks/useFreshOnReturn'
import { useSessionHydration } from '@/packages/hooks/useStore/useSessionStore'
import type { SessionInterface } from '@/packages/types/SessionInterface'

export const SessionHydrator = ({ session }: { session: SessionInterface }) => {
  useSessionHydration(session)
  useFreshOnReturn()
  return null
}
