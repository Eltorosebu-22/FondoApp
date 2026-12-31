import { useEffect } from 'react'
import { AppState } from 'react-native'

// Al abrir la app y al volver a ella. Recibe el `startRead` de la pantalla: ahí se muestran la carga y el error.
export const usePlanFresh = (startRead: (force?: boolean) => void) => {
  useEffect(() => {
    startRead(false)
    const watch = AppState.addEventListener('change', (state) => { if (state === 'active') startRead(false) })
    return () => watch.remove()
  }, [startRead])
}
