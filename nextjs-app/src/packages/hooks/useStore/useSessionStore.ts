import { useEffect } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { loadSession } from '@/packages/store/slices/session.slice'
import type { SessionInterface } from '@/packages/types/SessionInterface'
import { leaveApp } from '@/packages/utils/navigation'
import { useAppDispatch, useAppSelector } from './useAppStore'

export const useSessionStore = () => {
  const session = useAppSelector((s) => s.session.user)
  return { session, timezone: session?.timezone ?? 'America/Mexico_City', hasPlan: session ? session.plan.code !== 'none' : true }
}

// Guarda quién es y sale del panel si cerró la sesión en otra pestaña.
export const useSessionHydration = (session: SessionInterface) => {
  const dispatch = useAppDispatch()
  useEffect(() => { dispatch(loadSession(session)) }, [dispatch, session])
  useEffect(() => {
    const { data } = browserDb().auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') leaveApp() })
    return () => data.subscription.unsubscribe()
  }, [])
}
