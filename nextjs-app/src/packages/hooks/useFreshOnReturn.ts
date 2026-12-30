import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaFreshSession } from '@/packages/supabase/services/apiAuth'

const MAX_AGE = 300_000 // Igual que staleTimes en next.config.ts
// Solo pantallas de consulta: en las que tienen formularios, actualizar podría borrar lo que se está escribiendo.
const PAGES = ['/inicio', '/analisis', '/atletas', '/avisos']

// Al volver a la pestaña trae lo nuevo por detrás, si pasaron 5 minutos fuera. Lo que se ve no desaparece mientras llega.
// Sin relojes: una pestaña que nadie toca no pide nada.
export const useFreshOnReturn = () => {
  const router = useRouter()
  useEffect(() => {
    let left = Date.now()
    const onChange = () => {
      if (document.visibilityState === 'hidden') { left = Date.now(); return }
      if (Date.now() - left < MAX_AGE) return
      left = Date.now()
      if (!PAGES.includes(window.location.pathname)) return
      // Primero se renueva la sesión: el servidor no lo hace y, vencida, recargaría toda la página.
      void supaFreshSession(browserDb()).then(({ error }) => { if (!error) router.refresh() })
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [router])
}
