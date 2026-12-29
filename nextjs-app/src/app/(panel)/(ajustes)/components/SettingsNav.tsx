'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Suspense, useEffect, useRef, type ReactNode } from 'react'
import { SECTIONS, type Section } from '../configuracion/sections/list'

const ITEMS = [...SECTIONS.map((key) => ({ key, href: `/configuracion?seccion=${key}` })), { key: 'plan' as const, href: '/plan' }]
type Props = { children?: ReactNode }

const List = ({ current, children }: Props & { current?: Section | 'plan' }) => {
  const t = useTranslations('settings')
  const nav = useRef<HTMLElement>(null)
  // En el celular la lista se desliza: la sección abierta siempre queda a la vista.
  useEffect(() => {
    const box = nav.current
    const active = box?.querySelector<HTMLElement>('[aria-current]')
    if (box && active) box.scrollLeft = active.offsetLeft - (box.clientWidth - active.offsetWidth) / 2
  }, [current])
  return (
    <nav ref={nav} aria-label={t('title')} className="relative flex gap-1 overflow-x-auto lg:flex-col">
      {ITEMS.map(({ key, href }) => <Link key={key} href={href} aria-current={key === current ? 'page' : undefined} className={`flex min-h-12 items-center rounded-full px-5 font-bold whitespace-nowrap ${key === current ? 'bg-surface text-primary' : 'text-mute hover:text-ink'}`}>{t(`sections.${key}`)}</Link>)}
      {children}
    </nav>
  )
}

const Active = ({ children }: Props) => {
  const path = usePathname()
  const asked = useSearchParams().get('seccion') as Section
  return <List current={path === '/plan' ? 'plan' : SECTIONS.includes(asked) ? asked : 'cuenta'}>{children}</List>
}
export const SettingsNav = (props: Props) => <Suspense fallback={<List />}><Active {...props} /></Suspense>
