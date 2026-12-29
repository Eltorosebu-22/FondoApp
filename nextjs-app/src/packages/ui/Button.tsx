import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

type Tone = 'text' | 'plain' | 'primary' | 'outline' | 'quiet' | 'danger' | 'night' | 'nightOutline' | 'now' | 'onColor'
const TONES: Record<Tone, string> = {
  primary: 'border-primary bg-primary text-on-primary not-disabled:hover:border-primary-over not-disabled:hover:bg-primary-over not-disabled:active:border-primary-down not-disabled:active:bg-primary-down',
  outline: 'border-link bg-bg text-link not-disabled:hover:bg-outline-over not-disabled:active:bg-outline-down',
  quiet: 'border-transparent bg-surface text-ink not-disabled:hover:bg-surface-over not-disabled:active:bg-surface-down',
  danger: 'border-err-ink bg-bg text-err-ink not-disabled:hover:bg-err-over not-disabled:active:bg-err-down',
  night: 'border-night bg-night text-white not-disabled:hover:border-night-over not-disabled:hover:bg-night-over not-disabled:active:border-night-down not-disabled:active:bg-night-down',
  text: 'border-transparent bg-transparent px-3! text-link not-disabled:hover:bg-outline-over not-disabled:active:bg-outline-down',
  plain: 'border-transparent bg-bg text-link not-disabled:hover:bg-outline-over not-disabled:active:bg-outline-down',
  now: 'border-now bg-now text-night not-disabled:hover:border-now-over not-disabled:hover:bg-now-over not-disabled:active:border-now-down not-disabled:active:bg-now-down',
  onColor: 'border-white bg-transparent text-white not-disabled:hover:bg-white/10 not-disabled:active:bg-white/20',
  nightOutline: 'border-night bg-transparent text-night not-disabled:hover:bg-night/10 not-disabled:active:bg-night/20',
}
// Desactivado siempre es gris, sin importar el tipo. Ocupado conserva su color: ya se está haciendo.
const OFF = 'disabled:cursor-not-allowed disabled:active:scale-100 disabled:not-aria-busy:border-off disabled:not-aria-busy:bg-off disabled:not-aria-busy:text-off-ink'
const look = (tone: Tone, small?: boolean, className = '') =>
  `inline-flex items-center justify-center gap-2.5 rounded-full border-2 px-5 text-center font-bold transition-[transform,background-color,border-color] duration-[120ms] ease-brand active:scale-[.98] ${small ? 'min-h-11 text-[16px]' : 'min-h-12 text-[17px]'} ${OFF} ${TONES[tone]} ${className}`

type Look = { tone?: Tone; small?: boolean; icon?: IconName; className?: string; children: ReactNode }

export const Button = ({ tone = 'primary', small, icon, busy, className, children, disabled, type = 'button', ...rest }: Look & { busy?: boolean } & ComponentProps<'button'>) => (
  <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={look(tone, small, className)} {...rest}>
    {busy ? <span aria-hidden="true" className="size-5 shrink-0 animate-spin rounded-full border-[3px] border-current border-r-transparent" /> : icon && <Icon name={icon} />}{children}
  </button>
)
export const ButtonLink = ({ tone = 'primary', small, icon, className, children, ...rest }: Look & ComponentProps<typeof Link>) => (
  <Link className={look(tone, small, className)} {...rest}>{icon && <Icon name={icon} />}{children}</Link>
)
export const IconButton = ({ icon, label, className = '', type = 'button', ...rest }: { icon: IconName; label: string } & ComponentProps<'button'>) => (
  <button type={type} aria-label={label} title={label} className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full text-mute not-disabled:hover:bg-surface not-disabled:hover:text-ink not-disabled:active:bg-surface-down disabled:cursor-not-allowed disabled:text-off-ink disabled:opacity-50 ${className}`} {...rest}>
    <Icon name={icon} />
  </button>
)
