import { useSyncExternalStore } from 'react'

const WIDE = '(min-width: 1280px)'
const onChange = (change: () => void) => {
  const query = matchMedia(WIDE)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}
// En pantallas anchas el editor va al lado de la lista; en las demás, encima.
export const useIsWide = () => useSyncExternalStore(onChange, () => matchMedia(WIDE).matches, () => false)
