'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Suspense } from 'react'
import { useScrollToCurrent } from '@/packages/hooks/useScrollToCurrent'

type Props = { label: string; tabs: { href: string; label: string }[]; pills?: boolean }
const LINE = ['border-b-[3px] px-4', 'border-link text-link', 'border-transparent text-mute hover:text-ink']
const PILL = ['rounded-full px-[18px]', 'bg-primary text-on-primary', 'bg-surface hover:bg-surface-over active:bg-surface-down']
const List = ({ label, tabs, pills, path }: Props & { path: string }) => (
  <nav ref={useScrollToCurrent(path)} aria-label={label} className={`relative flex shrink-0 overflow-x-auto ${pills ? 'gap-2' : 'gap-1 border-b border-surface'}`}>
    {tabs.map((tab) => (
      <Link key={tab.href} href={tab.href} aria-current={path === tab.href ? 'page' : undefined} className={`flex min-h-12 items-center font-bold whitespace-nowrap ${(pills ? PILL : LINE)[0]} ${(pills ? PILL : LINE)[path === tab.href ? 1 : 2]}`}>{tab.label}</Link>
    ))}
  </nav>
)
const Active = (props: Props) => <List {...props} path={usePathname()} />
export const Tabs = (props: Props) => <Suspense fallback={<List {...props} path="" />}><Active {...props} /></Suspense>
