import type { ReactNode } from 'react'
import { Icon } from './Icon'

const TONES = { ok: 'bg-ok text-ok-ink', warn: 'bg-warn text-warn-ink', err: 'bg-err text-err-ink', info: 'bg-surface text-ink' }
// Aviso dentro de la página: siempre con icono y texto, nunca solo color.
export const Note = ({ tone = 'info', live, children }: { tone?: keyof typeof TONES; live?: boolean; children: ReactNode }) => (
  <div role={tone === 'err' ? 'alert' : live ? 'status' : undefined} className={`flex items-start gap-3 rounded-field px-4 py-3 ${TONES[tone]}`}>
    <span className="flex h-6 items-center"><Icon name={tone === 'ok' ? 'check' : tone === 'info' ? 'info' : 'alert'} size={18} /></span>
    <div className="min-w-0">{children}</div>
  </div>
)
