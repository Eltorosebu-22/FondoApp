'use client'

import { useTranslations } from 'next-intl'
import { useAuthStore } from '@/packages/hooks/useStore/useAuthStore'
import type { ReactNode } from 'react'
import { Logo } from '@/packages/ui/NavIcon'

export const AdminBar = ({ children }: { children: ReactNode }) => {
  const t = useTranslations('admin')
  const { isSaving, startLogout } = useAuthStore()
  return (
    <header className="on-night flex flex-wrap items-center gap-4 bg-side px-4 py-3 text-white sm:px-8"><Logo onDark /><span className="mr-auto rounded-full bg-now px-3 py-0.5 text-[14px] font-bold text-night">Admin</span>
      {children}<button type="button" disabled={isSaving} onClick={() => startLogout()} className="min-h-11 px-2 font-semibold">{t('logout')}</button></header>
  )
}
