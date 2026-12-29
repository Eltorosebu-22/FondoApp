'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Suspense, type ReactNode } from 'react'
import { useScrollToCurrent } from '@/packages/hooks/useScrollToCurrent'
import { Icon } from '@/packages/ui/Icon'
import { SECTIONS, type Section } from '../configuracion/sections/list'

const ITEMS = [...SECTIONS.map((key) => ({ key, href: `/configuracion?seccion=${key}` })), { key: 'plan' as const, href: '/plan' }, { key: 'perfil' as const, href: '/perfil' }]
type Props = { children?: ReactNode }

const List = ({ current, children }: Props & { current?: Section | 'plan' }) => {
  const t = useTranslations('settings')
  const nav = useScrollToCurrent(current)
  return (
    <nav ref={nav} aria-label={t('title')} className="relative flex gap-1 overflow-x-auto lg:flex-col">
      {ITEMS.map(({ key, href }) => <Link key={key} href={href} aria-current={key === current ? 'page' : undefined} className={`flex min-h-12 items-center rounded-full px-5 font-bold whitespace-nowrap justify-between gap-3 ${key === current ? 'bg-surface' : 'hover:bg-surface/60 active:bg-surface'}`}>{t(`sections.${key}`)}{(key === 'plan' || key === 'perfil') && <Icon name="right" size={14} className="text-mute max-lg:hidden" />}</Link>)}
      {children}
    </nav>
  )
}

const Active = ({ children }: Props) => {
  const path = usePathname()
  const asked = useSearchParams().get('seccion') as Section
  return <List current={path === '/plan' || path.startsWith('/plan/') ? 'plan' : SECTIONS.includes(asked) ? asked : 'cuenta'}>{children}</List>
}
export const SettingsNav = (props: Props) => <Suspense fallback={<List />}><Active {...props} /></Suspense>
