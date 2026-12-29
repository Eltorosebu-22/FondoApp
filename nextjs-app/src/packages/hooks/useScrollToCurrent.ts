import { useEffect, useRef } from 'react'

// En el celular las listas de pestañas se deslizan: la abierta siempre queda a la vista.
export const useScrollToCurrent = (current?: string) => {
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    const box = nav.current
    const active = box?.querySelector<HTMLElement>('[aria-current]')
    if (box && active) box.scrollLeft = active.offsetLeft - (box.clientWidth - active.offsetWidth) / 2
  }, [current])
  return nav
}
