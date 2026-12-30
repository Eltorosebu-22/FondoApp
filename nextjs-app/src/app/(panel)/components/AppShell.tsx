'use client'

import { useTranslations } from 'next-intl'
import { useRef, type ReactNode } from 'react'
import { IconButton } from '@/packages/ui/Button'
import { Logo } from '@/packages/ui/NavIcon'
import { SidebarNav } from './SidebarNav'
import { SideRail } from './SideRail'

export const AppShell = ({ children }: { children: ReactNode }) => {
  const drawer = useRef<HTMLDialogElement>(null)
  const t = useTranslations('common.menu')
  return (
    <div className="panel flex min-h-dvh flex-col lg:flex-row">
      <div className="on-night flex h-16 items-center justify-between bg-side px-4 text-white lg:hidden">
        <Logo onDark />
        <IconButton icon="menu" label={t('open')} onClick={() => drawer.current?.showModal()} className="text-white! hover:bg-white/10!" />
      </div>
      <dialog ref={drawer} aria-label={t('label')} onClick={(e) => { if (e.target === drawer.current || (e.target as HTMLElement).closest('a')) drawer.current?.close() }} className="on-night m-0 h-dvh max-h-none w-[280px] bg-side p-0 text-white">
        <SidebarNav open />
      </dialog>
      <SideRail />
      <main className="flex min-w-0 flex-1 flex-col gap-[22px] px-4 py-6 sm:px-6 lg:py-8 lg:pr-9 lg:pl-11">{children}</main>
    </div>
  )
}
