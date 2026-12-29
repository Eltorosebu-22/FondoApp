'use client'

import { useTranslations } from 'next-intl'
import { useRef, useState, type ReactNode } from 'react'
import { IconButton } from '@/packages/ui/Button'
import { Icon } from '@/packages/ui/Icon'
import { Logo } from '@/packages/ui/NavIcon'
import { SidebarNav } from './SidebarNav'

export const AppShell = ({ children }: { children: ReactNode }) => {
  const [collapsed, setCollapsed] = useState(false)
  const drawer = useRef<HTMLDialogElement>(null)
  const t = useTranslations('common.menu')
  return (
    <div className="panel flex min-h-dvh flex-col lg:flex-row">
      <div className="on-night flex h-16 items-center justify-between bg-side px-4 text-white lg:hidden">
        <Logo onDark />
        <IconButton icon="menu" label={t('open')} onClick={() => drawer.current?.showModal()} className="text-white! hover:bg-white/10!" />
      </div>
      <dialog ref={drawer} aria-label={t('label')} onClick={(e) => { if (e.target === drawer.current || (e.target as HTMLElement).closest('a')) drawer.current?.close() }} className="on-night m-0 h-dvh max-h-none w-[280px] bg-side p-0 text-white">
        <SidebarNav collapsed={false} />
      </dialog>
      <aside className={`on-night sticky top-3 z-10 my-3 ml-3 hidden h-[calc(100dvh-24px)] shrink-0 rounded-card bg-side text-white transition-[width] duration-[280ms] ease-brand lg:block ${collapsed ? 'w-20' : 'w-[248px]'}`}>
        <button type="button" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} aria-label={collapsed ? t('open') : t('close')} className="absolute top-[27px] -right-[17px] z-10 flex size-[34px] items-center justify-center rounded-full border border-edge bg-bg text-link shadow-md">
          <Icon name="left" size={14} className={collapsed ? 'rotate-180' : ''} />
        </button>
        <SidebarNav collapsed={collapsed} />
      </aside>
      <main className="flex min-w-0 flex-1 flex-col gap-[22px] px-4 py-6 sm:px-6 lg:py-8 lg:pr-9 lg:pl-11">{children}</main>
    </div>
  )
}
