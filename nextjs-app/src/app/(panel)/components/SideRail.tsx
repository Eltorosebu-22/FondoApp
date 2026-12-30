'use client'

import { useEffect, useRef, useState } from 'react'
import { SidebarNav } from './SidebarNav'

// La barra fija del panel: siempre cerrada; se abre encima del contenido, sin moverlo.
export const SideRail = () => {
  const [open, setOpen] = useState(false)
  const rail = useRef<HTMLElement>(null)
  const firstTouch = useRef(false)

  // Con el dedo no hay «quitar el mouse»: se cierra al tocar fuera.
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!rail.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  return (
    <div className="on-night sticky top-3 z-30 my-3 ml-3 hidden h-[calc(100dvh-24px)] w-20 shrink-0 text-white lg:block">
      <aside
        ref={rail}
        data-open={open}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(true) }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setOpen(false) }}
        onPointerDown={(e) => { firstTouch.current = !open && e.pointerType !== 'mouse' }}
        onKeyDown={(e) => { firstTouch.current = false; if (e.key === 'Escape') setOpen(false) }}
        onFocus={(e) => { if (e.target.matches(':focus-visible')) setOpen(true) }}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
        onClickCapture={(e) => {
          // En tablet el primer toque solo la abre; el segundo elige.
          if (firstTouch.current) { firstTouch.current = false; e.preventDefault(); e.stopPropagation(); setOpen(true) }
          else if ((e.target as HTMLElement).closest('a')) setOpen(false)
        }}
        className={`absolute inset-y-0 left-0 overflow-hidden rounded-card bg-side transition-[width,box-shadow] duration-[280ms] ease-brand ${open ? 'w-[248px] shadow-[0_18px_48px_rgb(14_22_56/0.28)]' : 'w-20'}`}
      >
        <SidebarNav open={open} />
      </aside>
    </div>
  )
}
