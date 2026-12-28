'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Suspense } from 'react'

type Props = { label: string; tabs: { href: string; label: string }[] }
const List = ({ label, tabs, path }: Props & { path: string }) => (
  <nav aria-label={label} className="flex gap-1 overflow-x-auto border-b border-surface">
    {tabs.map((tab) => (
      <Link key={tab.href} href={tab.href} aria-current={path === tab.href ? 'page' : undefined} className={`flex min-h-12 items-center border-b-[3px] px-4 font-bold whitespace-nowrap ${path === tab.href ? 'border-primary text-primary' : 'border-transparent text-mute hover:text-ink'}`}>{tab.label}</Link>
    ))}
  </nav>
)
const Active = (props: Props) => <List {...props} path={usePathname()} />
export const Tabs = (props: Props) => <Suspense fallback={<List {...props} path="" />}><Active {...props} /></Suspense>
