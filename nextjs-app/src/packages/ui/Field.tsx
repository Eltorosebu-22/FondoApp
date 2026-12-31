'use client'

import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Icon } from './Icon'

const BOX = 'w-full rounded-field border border-edge bg-bg px-4 text-[16px] text-ink placeholder:text-mute focus:border-2 focus:border-link focus:px-[15px] focus:outline-3 focus:outline-offset-0 focus:outline-ring disabled:cursor-not-allowed disabled:border-off disabled:bg-off disabled:text-off-ink aria-invalid:border-2 aria-invalid:border-err-ink'

type Shell = { label: string; hint?: string; error?: string }
const Wrap = ({ id, label, hint, error, children }: Shell & { id: string; children: ReactNode }) => {
  const t = useTranslations('common')
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[14px] leading-5 font-semibold">{label}</label>
      {children}
      {error
        ? <p id={`${id}-note`} className="text-[14px] leading-5 text-err-ink"><strong>{t('errorLabel')}:</strong> {error}</p>
        : hint && <p id={`${id}-note`} className="text-[14px] leading-5 text-mute">{hint}</p>}
    </div>
  )
}
const aria = (id: string, { hint, error }: Shell) => ({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? `${id}-note` : undefined })

export const TextField = ({ label, hint, error, className = '', ...rest }: Shell & ComponentProps<'input'>) => {
  const id = useId()
  return <Wrap id={id} {...{ label, hint, error }}><input {...aria(id, { label, hint, error })} className={`${BOX} h-[52px] ${className}`} {...rest} /></Wrap>
}
export const PasswordField = ({ label, hint, error, ...rest }: Shell & ComponentProps<'input'>) => {
  const id = useId()
  const t = useTranslations('common.password')
  const [shown, setShown] = useState(false)
  return (
    <Wrap id={id} {...{ label, hint, error }}>
      <div className="relative">
        <input {...aria(id, { label, hint, error })} {...rest} type={shown ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} className={`${BOX} h-[52px] pr-24`} />
        <button type="button" aria-pressed={shown} aria-label={t(shown ? 'hideLabel' : 'showLabel')} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-1 min-w-12 rounded-field px-3 text-[14px] font-bold text-link">{t(shown ? 'hide' : 'show')}</button>
      </div>
    </Wrap>
  )
}
// Aceptar algo. Los enlaces van dentro del texto y se abren sin marcar la casilla.
export const CheckField = ({ label, error, checked, onCheck, name }: { label: ReactNode; error?: string; checked: boolean; onCheck: (on: boolean) => void; name?: string }) => {
  const id = useId()
  const t = useTranslations('common')
  return (
    <div className="flex flex-col gap-1.5">
      <label className={`relative flex cursor-pointer items-start gap-3 rounded-field border p-4 ${error ? 'border-2 border-err-ink' : 'border-edge'}`}>
        <input type="checkbox" name={name} checked={checked} onChange={(e) => onCheck(e.target.checked)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-note` : undefined} className="peer sr-only" />
        <span aria-hidden="true" className={`flex size-8 shrink-0 items-center justify-center rounded-full border-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-link ${checked ? 'border-primary bg-primary text-on-primary' : 'border-edge'}`}>{checked && <Icon name="check" size={18} />}</span>
        <span className="pt-1">{label}</span>
      </label>
      {error && <p id={`${id}-note`} className="text-[14px] leading-5 text-err-ink"><strong>{t('errorLabel')}:</strong> {error}</p>}
    </div>
  )
}
export const TextArea = ({ label, hint, error, rows = 4, ...rest }: Shell & ComponentProps<'textarea'>) => {
  const id = useId()
  return <Wrap id={id} {...{ label, hint, error }}><textarea {...aria(id, { label, hint, error })} rows={rows} className={`${BOX} py-3`} {...rest} /></Wrap>
}
export const SelectField = ({ label, hint, error, children, ...rest }: Shell & ComponentProps<'select'>) => {
  const id = useId()
  return <Wrap id={id} {...{ label, hint, error }}><select {...aria(id, { label, hint, error })} className={`${BOX} h-[52px]`} {...rest}>{children}</select></Wrap>
}
export const SearchField = ({ label, onSearch, value }: { label: string; value: string; onSearch: (text: string) => void }) => {
  const t = useTranslations('common')
  return (
    <label className="flex h-12 w-full items-center gap-2.5 rounded-full border border-edge bg-bg px-[18px] text-mute focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-link sm:max-w-80">
      <Icon name="search" size={18} />
      <input type="search" aria-label={label} placeholder={t('search')} value={value} onChange={(e) => onSearch(e.target.value)} className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-mute" />
    </label>
  )
}
// `busy`: se está guardando. No acepta otro toque, pero no se pinta de gris como si no se pudiera usar.
export const Switch = ({ label, hint, checked, onToggle, disabled, busy }: { label: string; hint?: string; checked: boolean; onToggle: (on: boolean) => void; disabled?: boolean; busy?: boolean }) => (
  <button type="button" role="switch" aria-checked={checked} aria-busy={busy || undefined} disabled={disabled} onClick={() => { if (!busy) onToggle(!checked) }} className="group flex min-h-[76px] w-full items-center gap-4 py-3 text-left disabled:cursor-not-allowed">
    <span className="min-w-0 flex-1"><strong className="block">{label}</strong>{hint && <span className="block text-mute">{hint}</span>}</span>
    <span aria-hidden="true" className={`flex h-[34px] w-14 shrink-0 items-center rounded-full p-1 transition-colors duration-200 ease-brand ${checked ? 'justify-end' : 'justify-start'} ${disabled ? 'bg-off' : checked ? 'bg-primary group-hover:bg-primary-over' : 'bg-[#7480a5]'}`}><span className={`size-[26px] rounded-full ${disabled ? 'bg-[#f7f8fa]' : 'bg-white'}`} /></span>
  </button>
)
export const Chips = <T extends string | number>({ label, options, value, onPick, wrap = true, tone = 'primary' }: { label: string; options: { value: T; label: string }[]; value: T; onPick: (value: T) => void; wrap?: boolean; tone?: 'primary' | 'night' }) => (
  <div role="group" aria-label={label} className={`flex gap-2 ${wrap ? 'flex-wrap' : 'overflow-x-auto'}`}>
    {options.map((o) => (
      <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onPick(o.value)} className={`min-h-11 rounded-full px-[18px] font-bold whitespace-nowrap ${o.value === value ? (tone === 'night' ? 'bg-ink text-bg' : 'bg-primary text-on-primary') : 'bg-surface text-ink hover:bg-surface-over active:bg-surface-down'}`}>{o.label}</button>
    ))}
  </div>
)
// Una entre pocas, con su explicación debajo.
export const RadioCards = <T extends string>({ legend, name, options, value, onPick }: { legend: string; name: string; options: { value: T; label: string; text: string }[]; value: T; onPick: (value: T) => void }) => (
  <fieldset className="flex min-w-0 flex-col gap-2">
    <legend className="pb-1.5 text-[14px] leading-5 font-semibold">{legend}</legend>
    {options.map((o) => (
      <label key={o.value} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-field border-2 px-4 py-3 ${value === o.value ? 'border-link' : 'border-surface'}`}>
        <input type="radio" name={name} checked={value === o.value} onChange={() => onPick(o.value)} className="mt-1 size-4 shrink-0 accent-[var(--link)]" />
        <span className="min-w-0"><strong className="block">{o.label}</strong><span className="text-[14px] leading-5 text-mute">{o.text}</span></span>
      </label>
    ))}
  </fieldset>
)
