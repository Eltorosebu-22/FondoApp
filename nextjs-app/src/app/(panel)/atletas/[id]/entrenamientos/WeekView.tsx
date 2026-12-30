'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { WeekList } from '@/packages/components/week/WeekList'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { WeekInterface } from '@/packages/types/WeekInterface'
import { ButtonLink } from '@/packages/ui/Button'
import { Icon } from '@/packages/ui/Icon'
import { addDays, dayMonth } from '@/packages/utils/dates'
import { ViewSwitch } from './ViewSwitch'

const ARROW = 'inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-surface text-link hover:bg-surface-over active:bg-surface-down'

export const WeekView = ({ base, week, weight }: { base: string; week: WeekInterface; weight: UnitsInterface['weight'] }) => {
  const t = useTranslations('week')
  const { from, today } = week
  const to = addDays(from, 6)
  const go = (day: string) => `${base}?ver=semana&desde=${day}`
  return (
    <div className="flex flex-col gap-4">
      <ViewSwitch base={base} from={from} view="week" />
      <div className="flex flex-wrap items-center gap-3">
        <Link href={go(addDays(from, -7))} scroll={false} aria-label={t('before')} title={t('before')} className={ARROW}><Icon name="left" /></Link>
        <h2 className="min-w-44 text-center">{t('of', { from: dayMonth(from), to: dayMonth(to) })}</h2>
        <Link href={go(addDays(from, 7))} scroll={false} aria-label={t('after')} title={t('after')} className={ARROW}><Icon name="right" /></Link>
        {(today < from || today > to) && <ButtonLink small tone="text" scroll={false} href={go(today)}>{t('now')}</ButtonLink>}
      </div>
      <p className="text-mute">{t('hint')}</p>
      <WeekList week={week} weight={weight} />
    </div>
  )
}
