import type { ReactNode } from 'react'
import { initials } from '@/packages/utils/text'

export const PageHeader = ({ title, note, actions }: { title: ReactNode; note?: ReactNode; actions?: ReactNode }) => (
  <header className="flex flex-wrap items-center justify-between gap-4">
    <div className="min-w-0">
      <h1 className="text-[28px] leading-8 lg:text-[34px] lg:leading-[37px]">{title}</h1>
      {note && <p className="pt-1 text-mute">{note}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
  </header>
)
export const Card = ({ title, note, action, children, className = '' }: { title?: ReactNode; note?: ReactNode; action?: ReactNode; children?: ReactNode; className?: string }) => (
  <section className={`min-w-0 rounded-card border border-surface p-5 sm:p-6 ${className}`}>
    {(title || action) && (
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3">
        <div>{title && <h2>{title}</h2>}{note && <p className="text-mute">{note}</p>}</div>{action}
      </div>
    )}
    {children}
  </section>
)
export const EmptyState = ({ title, text, action }: { title: string; text?: string; action?: ReactNode }) => (
  <div className="flex flex-col items-center gap-3 rounded-card bg-soft px-6 py-12 text-center">
    <h2>{title}</h2>{text && <p className="max-w-[46ch] text-mute">{text}</p>}{action}
  </div>
)
export const Avatar = ({ name, size = 44 }: { name: string; size?: number }) => (
  <span aria-hidden="true" style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-full bg-surface text-[15px] font-bold text-primary">{initials(name)}</span>
)
const BADGES = { ok: 'bg-ok text-ok-ink', warn: 'bg-warn text-warn-ink', err: 'bg-err text-err-ink', off: 'bg-off text-mute', plain: 'bg-surface text-ink', now: 'bg-now text-night' }
export type BadgeTone = keyof typeof BADGES
export const Badge = ({ tone = 'plain', children }: { tone?: BadgeTone; children: ReactNode }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[14px] leading-5 font-semibold ${BADGES[tone]}`}>{children}</span>
)
export const Meter = ({ value, label, className = '' }: { value: number; label: string; className?: string }) => (
  <span role="img" aria-label={`${label}: ${value}%`} className={`block h-2 overflow-hidden rounded-full bg-surface ${className}`}>
    <span className="block h-2 rounded-full bg-primary" style={{ width: `${Math.min(100, value)}%` }} />
  </span>
)
export const Skeleton = ({ className = '' }: { className?: string }) => <div aria-hidden="true" className={`animate-pulse rounded-card bg-surface ${className}`} />
export const PageSkeleton = ({ rows = 5 }: { rows?: number }) => (
  <div className="flex flex-col gap-3" role="status" aria-label="Cargando">
    {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-16" />)}
  </div>
)
