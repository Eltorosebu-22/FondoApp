import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

type Tone = 'primary' | 'outline' | 'quiet' | 'danger' | 'night' | 'nightOutline' | 'now' | 'onColor'
const TONES: Record<Tone, string> = {
  primary: 'border-primary bg-primary text-on-primary',
  outline: 'border-primary bg-bg text-primary',
  quiet: 'border-transparent bg-surface text-ink',
  danger: 'border-err-ink bg-bg text-err-ink',
  night: 'border-night bg-night text-white',
  now: 'border-now bg-now text-night',
  onColor: 'border-white bg-transparent text-white',
  nightOutline: 'border-night bg-transparent text-night',
}
const look = (tone: Tone, small?: boolean, className = '') =>
  `inline-flex items-center justify-center gap-2.5 rounded-full border-2 px-5 text-center font-bold transition-transform duration-[120ms] ease-brand active:scale-[.98] disabled:opacity-55 ${small ? 'min-h-11 text-[15px]' : 'min-h-12 text-[17px]'} ${TONES[tone]} ${className}`

type Look = { tone?: Tone; small?: boolean; icon?: IconName; className?: string; children: ReactNode }

export const Button = ({ tone = 'primary', small, icon, busy, className, children, disabled, type = 'button', ...rest }: Look & { busy?: boolean } & ComponentProps<'button'>) => (
  <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={look(tone, small, className)} {...rest}>
    {icon && <Icon name={icon} />}{children}
  </button>
)
export const ButtonLink = ({ tone = 'primary', small, icon, className, children, ...rest }: Look & ComponentProps<typeof Link>) => (
  <Link className={look(tone, small, className)} {...rest}>{icon && <Icon name={icon} />}{children}</Link>
)
export const IconButton = ({ icon, label, className = '', type = 'button', ...rest }: { icon: IconName; label: string } & ComponentProps<'button'>) => (
  <button type={type} aria-label={label} title={label} className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full text-mute hover:bg-surface hover:text-ink disabled:opacity-40 ${className}`} {...rest}>
    <Icon name={icon} />
  </button>
)
