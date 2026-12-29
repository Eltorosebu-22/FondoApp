import { useEffect, useSyncExternalStore } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { loadSession } from '@/packages/store/slices/session.slice'
import type { SessionInterface } from '@/packages/types/SessionInterface'
import { leaveApp } from '@/packages/utils/navigation'
import { useAppDispatch, useAppSelector } from './useAppStore'

const onNothing = () => () => {}
export const useSessionStore = () => {
  const stored = useAppSelector((s) => s.session.user)
  // La página llega por partes: al conectar cada una se usa lo mismo que vio el servidor (sin sesión) para que coincidan.
  const isReady = useSyncExternalStore(onNothing, () => true, () => false)
  const session = isReady ? stored : null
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
