'use client'

import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Icon } from './Icon'

const BOX = 'w-full rounded-field border border-edge bg-bg px-4 text-[16px] text-ink placeholder:text-mute disabled:opacity-60 aria-invalid:border-2 aria-invalid:border-err-ink'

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
        <button type="button" aria-pressed={shown} aria-label={t(shown ? 'hideLabel' : 'showLabel')} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-1 min-w-12 rounded-field px-3 text-[14px] font-bold text-primary">{t(shown ? 'hide' : 'show')}</button>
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
      <label className={`flex cursor-pointer items-start gap-3 rounded-field border p-4 ${error ? 'border-2 border-err-ink' : 'border-edge'}`}>
        <input type="checkbox" name={name} checked={checked} onChange={(e) => onCheck(e.target.checked)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-note` : undefined} className="mt-0.5 size-5 shrink-0 accent-(--primary)" /><span>{label}</span>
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
    <label className="flex h-12 w-full items-center gap-2.5 rounded-full border border-edge px-[18px] text-mute focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-primary sm:max-w-80">
      <Icon name="search" size={18} />
      <input type="search" aria-label={label} placeholder={t('search')} value={value} onChange={(e) => onSearch(e.target.value)} className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-mute" />
    </label>
  )
}
export const Switch = ({ label, hint, checked, onToggle, disabled }: { label: string; hint?: string; checked: boolean; onToggle: (on: boolean) => void; disabled?: boolean }) => (
  <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onToggle(!checked)} className="flex min-h-[60px] w-full items-center justify-between gap-4 text-left disabled:opacity-55">
    <span><span className="block font-semibold">{label}</span>{hint && <span className="block text-[14px] leading-5 text-mute">{hint}</span>}</span>
    <span aria-hidden="true" className={`flex h-8 w-[52px] shrink-0 items-center rounded-full p-1 transition-colors duration-200 ease-brand ${checked ? 'justify-end bg-primary' : 'justify-start bg-edge'}`}><span className="size-6 rounded-full bg-bg" /></span>
  </button>
)
export const Chips = <T extends string | number>({ label, options, value, onPick, wrap = true }: { label: string; options: { value: T; label: string }[]; value: T; onPick: (value: T) => void; wrap?: boolean }) => (
  <div role="group" aria-label={label} className={`flex gap-2 ${wrap ? 'flex-wrap' : 'overflow-x-auto'}`}>
    {options.map((o) => (
      <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onPick(o.value)} className={`min-h-11 rounded-full px-[18px] text-[14px] font-bold whitespace-nowrap ${o.value === value ? 'bg-primary text-on-primary' : 'bg-surface text-ink'}`}>{o.label}</button>
    ))}
  </div>
)
