import type { ReactNode } from 'react'
import { IconTile } from './IconTile'
import type { NavIconName } from './NavIcon'

// Fila de ajuste: qué es, para qué sirve y, a la derecha, lo que se puede hacer.
export const SettingRow = ({ icon, title, text, children }: { icon?: NavIconName; title: ReactNode; text: ReactNode; children?: ReactNode }) => (
  <div className="flex min-h-[76px] flex-wrap items-center gap-4 py-3">
    <div className="flex min-w-0 flex-1 basis-60 items-center gap-4">
      {icon && <IconTile name={icon} />}
      <div className="min-w-0 flex-1"><strong className="block">{title}</strong><div className="text-mute">{text}</div></div>
    </div>
    {children}
  </div>
)
// Las filas van separadas por una línea, también la primera.
export const Rows = ({ children }: { children: ReactNode }) => <div className="divide-y divide-surface border-t border-surface">{children}</div>
