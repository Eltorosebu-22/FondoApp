import { useEffect, useState } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { dropSessionCookies } from '@/packages/supabase/cookie'
import { supaRenew } from '@/packages/supabase/services/apiAuth'
import { ownPath } from '@/packages/utils/navigation'
import { unwrap } from '@/packages/utils/result'

const renew = async (): Promise<boolean> => {
  try {
    const isAlive = unwrap(await supaRenew(browserDb()))
    if (!isAlive) dropSessionCookies() // Sin cookie, el proxy la manda a entrar. Si se quedara, daría vueltas.
    // Carga completa: olvida las pantallas que se pidieron con la sesión vencida.
    window.location.replace(ownPath(new URLSearchParams(window.location.search).get('volver')))
    return true
  } catch {
    return false
  }
}

// Renueva la sesión desde el navegador y regresa a donde iba la persona (ADR-065).
export const useRenewStore = () => {
  const [hasFailed, setHasFailed] = useState(false)
  useEffect(() => { void renew().then((done) => setHasFailed(!done)) }, [])
  // Recarga: la librería recuerda el fallo un minuto y no volvería a intentarlo.
  const startRenew = () => window.location.reload()
  return { hasFailed, startRenew }
}
