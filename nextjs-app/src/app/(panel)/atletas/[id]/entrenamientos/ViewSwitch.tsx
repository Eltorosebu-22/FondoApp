'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'

// Las dos formas de ver lo asignado. Son enlaces: se conserva la semana y sirve «atrás».
export const ViewSwitch = ({ base, from, view }: { base: string; from: string; view: 'calendar' | 'week' }) => {
  const t = useTranslations('week')
  const links = { calendar: `${base}?desde=${from}`, week: `${base}?ver=semana&desde=${from}` }
  return (
    <nav aria-label={t('view')} className="inline-flex max-w-full flex-wrap self-start rounded-[28px] bg-surface p-1">
      {(['calendar', 'week'] as const).map((key) => <Link key={key} href={links[key]} scroll={false} aria-current={key === view ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-full px-5 font-bold ${key === view ? 'bg-primary text-on-primary' : 'hover:bg-surface-over active:bg-surface-down'}`}>{t(key)}</Link>)}
    </nav>
  )
}
