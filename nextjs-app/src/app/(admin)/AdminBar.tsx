'use client'

import type { ReactNode } from 'react'
import { LogoutButton } from '@/packages/components/LogoutButton'
import { Logo } from '@/packages/ui/NavIcon'

export const AdminBar = ({ children }: { children: ReactNode }) => (
  <header className="on-night flex flex-wrap items-center gap-4 bg-side px-4 py-3 text-white sm:px-8"><Logo onDark /><span className="mr-auto rounded-full bg-now px-3 py-0.5 text-[14px] font-bold text-night">Admin</span>
    {children}<LogoutButton tone="onColor" small /></header>
)
