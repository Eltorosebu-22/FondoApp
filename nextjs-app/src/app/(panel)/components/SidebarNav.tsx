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
  { key: 'business', items: [{ href: '/citas', key: 'appointments' }, { href: '/mensualidades', key: 'fees' }, { href: '/analisis', key: 'analysis' }] },
]
const BOTTOM: Item[] = [{ href: '/avisos', key: 'notices' }, { href: '/configuracion', key: 'settings' }]
// Pantallas que se abren desde Configuración.
const INSIDE_SETTINGS = ['/plan', '/contenido', '/perfil']
type Props = { open: boolean }
// Cerrada, los textos solo se desvanecen: el lector de pantalla los sigue leyendo y nada cambia de lugar.
const fade = (visible: boolean) => `transition-opacity duration-[280ms] ease-brand ${visible ? '' : 'opacity-0'}`

const NavLink = ({ item, active, open, dot }: { item: Item; active: boolean; open: boolean; dot?: boolean }) => {
  const t = useTranslations('common.menu')
  return (
    <Link href={item.href} aria-current={active ? 'page' : undefined} className={`flex h-11 shrink-0 items-center gap-[15px] overflow-hidden rounded-full pl-[17px] whitespace-nowrap ${active ? 'bg-now font-bold text-night' : 'font-semibold hover:bg-white/10'}`}>
      <span className="relative flex">
        <NavIcon name={item.key} accent={active ? '#1B3FC4' : '#FFD21F'} />
        {dot && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-unread ring-2 ring-side"><span className="sr-only">{t('unread')}</span></span>}
      </span>
      <span className={fade(open)}>{t(item.key)}</span>
    </Link>
  )
}

const Links = ({ open, path }: Props & { path: string }) => {
  const t = useTranslations('common')
  const { session } = useSessionStore()
  const isIn = (href: string) => path === href || path.startsWith(`${href}/`)
  const is = (href: string) => isIn(href) || (href === '/configuracion' && INSIDE_SETTINGS.some(isIn))
  return (
    <div className="flex h-full flex-col gap-0.5 overflow-x-hidden overflow-y-auto px-3 pt-5 pb-3.5 [scrollbar-width:none]">
      <div className="relative mb-3.5 h-12 shrink-0">
        <span aria-hidden="true" className={`absolute top-[11px] left-[13px] ${fade(!open)}`}><Logo onDark compact /></span>
        <span className={`absolute inset-y-0 left-[13px] flex items-center gap-3 whitespace-nowrap ${fade(open)}`}>
          <Logo onDark /><span className="rounded-full bg-now px-[11px] py-[3px] text-[14px] leading-5 font-bold text-night">{t('coach')}</span>
        </span>
      </div>
      <nav aria-label={t('menu.label')} className="flex flex-col gap-0.5">
        {GROUPS.map((group, i) => (
          <div key={i} className="flex flex-col gap-0.5">
            {group.key && (
              <span className="relative block h-8 shrink-0">
                <span className={`absolute inset-x-3 top-[15px] h-px bg-white/15 ${fade(!open)}`} />
                <span className={`absolute bottom-0 left-[17px] text-[14px] leading-6 whitespace-nowrap text-white/75 ${fade(open)}`}>{t(`menu.${group.key}`)}</span>
              </span>
            )}
            {group.items.map((item) => <NavLink key={item.href} item={item} active={is(item.href)} open={open} />)}
          </div>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-0.5 pt-3">
        {BOTTOM.map((item) => <NavLink key={item.href} item={item} active={is(item.href)} open={open} dot={item.key === 'notices' && session?.hasUnread} />)}
        {session && (
          <Link href="/plan" className={`my-2 flex w-[224px] shrink-0 flex-col gap-1.5 rounded-[20px] bg-white/10 px-4 pt-2.5 pb-3 text-[14px] leading-5 ${fade(open)}`}>
            {session.plan.code === 'none'
              ? <><strong>{t('plan.none')}</strong><span>{t('plan.start')}</span></>
              : <><span className="flex flex-wrap justify-between gap-x-2"><strong>{session.plan.name}</strong>{t('plan.seats', { used: session.athletes, max: session.plan.maxAthletes })}</span>
                <span className="block h-1.5 overflow-hidden rounded-full bg-white/25"><span className="block h-1.5 rounded-full bg-now" style={{ width: `${Math.min(100, (session.athletes / Math.max(1, session.plan.maxAthletes)) * 100)}%` }} /></span></>}
          </Link>
        )}
        {session && (
          <Link href="/configuracion" className="flex h-[52px] shrink-0 items-center gap-3 overflow-hidden rounded-full pl-2 whitespace-nowrap hover:bg-white/10">
            <Avatar name={session.name} size={40} /><strong className={fade(open)}>{session.name}</strong>
          </Link>
        )}
      </div>
    </div>
  )
}

const Active = ({ open }: Props) => <Links open={open} path={usePathname()} />
// La ruta activa se conoce en la petición; mientras tanto se pinta el mismo menú sin marcar.
export const SidebarNav = ({ open }: Props) => <Suspense fallback={<Links open={open} path="" />}><Active open={open} /></Suspense>
