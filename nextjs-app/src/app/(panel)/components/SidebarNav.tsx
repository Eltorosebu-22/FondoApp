'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Suspense } from 'react'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import { Avatar } from '@/packages/ui/Layout'
import { Logo, NavIcon, type NavIconName } from '@/packages/ui/NavIcon'

type Item = { href: string; key: NavIconName }
// Primero lo de todos los días (ADR-074). Una función nueva entra en una sección que ya existe.
const GROUPS: { key?: 'business'; items: Item[] }[] = [
  { items: [{ href: '/inicio', key: 'home' }, { href: '/rutinas', key: 'workouts' }, { href: '/ejercicios', key: 'exercises' }, { href: '/calendario', key: 'calendar' }, { href: '/atletas', key: 'athletes' }] },
  { key: 'business', items: [{ href: '/citas', key: 'appointments' }, { href: '/analisis', key: 'analysis' }] },
]
const BOTTOM: Item[] = [{ href: '/avisos', key: 'notices' }, { href: '/configuracion', key: 'settings' }]
// Pantallas que se abren desde Configuración.
const INSIDE_SETTINGS = ['/plan', '/contenido', '/perfil']
type Props = { collapsed: boolean }

const NavLink = ({ item, active, collapsed, dot }: { item: Item; active: boolean; collapsed: boolean; dot?: boolean }) => {
  const t = useTranslations('common.menu')
  return (
    <Link href={item.href} title={t(item.key)} aria-current={active ? 'page' : undefined} className={`flex h-11 shrink-0 items-center gap-[15px] overflow-hidden rounded-full pl-[17px] whitespace-nowrap ${active ? 'bg-now font-bold text-night' : 'font-semibold hover:bg-white/10'}`}>
      <span className="relative flex">
        <NavIcon name={item.key} accent={active ? '#1B3FC4' : '#FFD21F'} />
        {dot && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-unread ring-2 ring-side"><span className="sr-only">{t('unread')}</span></span>}
      </span>
      <span className={collapsed ? 'sr-only' : ''}>{t(item.key)}</span>
    </Link>
  )
}

const Links = ({ collapsed, path }: Props & { path: string }) => {
  const t = useTranslations('common')
  const { session } = useSessionStore()
  const isIn = (href: string) => path === href || path.startsWith(`${href}/`)
  const is = (href: string) => isIn(href) || (href === '/configuracion' && INSIDE_SETTINGS.some(isIn))
  return (
    <div className="flex h-full flex-col gap-0.5 overflow-x-hidden overflow-y-auto px-3 pt-5 pb-3.5 [scrollbar-width:none]">
      <div className="mb-3.5 flex h-12 shrink-0 items-center gap-3 px-[13px]">
        <Logo onDark compact={collapsed} />
        {!collapsed && <span className="rounded-full bg-now px-[11px] py-[3px] text-[14px] leading-5 font-bold text-night">{t('coach')}</span>}
      </div>
      <nav aria-label={t('menu.label')} className="flex flex-col gap-0.5">
        {GROUPS.map((group, i) => (
          <div key={i} className="flex flex-col gap-0.5">
            {group.key && (collapsed ? <span className="mx-3 my-3.5 h-px bg-white/15" /> : <span className="px-[17px] pt-2 text-[14px] leading-6 opacity-75">{t(`menu.${group.key}`)}</span>)}
            {group.items.map((item) => <NavLink key={item.href} item={item} active={is(item.href)} collapsed={collapsed} />)}
          </div>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-0.5 pt-3">
        {BOTTOM.map((item) => <NavLink key={item.href} item={item} active={is(item.href)} collapsed={collapsed} dot={item.key === 'notices' && session?.hasUnread} />)}
        {session && !collapsed && (
          <Link href="/plan" className="my-2 flex flex-col gap-1.5 rounded-[20px] bg-white/10 px-4 pt-2.5 pb-3 text-[14px] leading-5">
            {session.plan.code === 'none'
              ? <><strong>{t('plan.none')}</strong><span>{t('plan.start')}</span></>
              : <><span className="flex flex-wrap justify-between gap-x-2"><strong>{session.plan.name}</strong>{t('plan.seats', { used: session.athletes, max: session.plan.maxAthletes })}</span>
                <span className="block h-1.5 overflow-hidden rounded-full bg-white/25"><span className="block h-1.5 rounded-full bg-now" style={{ width: `${Math.min(100, (session.athletes / Math.max(1, session.plan.maxAthletes)) * 100)}%` }} /></span></>}
          </Link>
        )}
        {session && (
          <Link href="/configuracion" title={session.name} className="flex h-[52px] shrink-0 items-center gap-3 overflow-hidden rounded-full pl-2 whitespace-nowrap hover:bg-white/10">
            <Avatar name={session.name} size={40} /><strong className={collapsed ? 'sr-only' : ''}>{session.name}</strong>
          </Link>
        )}
      </div>
    </div>
  )
}

const Active = ({ collapsed }: Props) => <Links collapsed={collapsed} path={usePathname()} />
// La ruta activa se conoce en la petición; mientras tanto se pinta el mismo menú sin marcar.
export const SidebarNav = ({ collapsed }: Props) => <Suspense fallback={<Links collapsed={collapsed} path="" />}><Active collapsed={collapsed} /></Suspense>
