import Link from 'next/link'
import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import type { EnrollmentInterface } from '@/packages/types/EnrollmentInterface'
import { Avatar, Badge } from '@/packages/ui/Layout'
import { ConfirmButton } from '@/packages/ui/ConfirmButton'
import { daysBetween, shortDay } from '@/packages/utils/dates'
import { isOpenPause, pauseOf, weekOfEnrollment } from '@/packages/utils/enrollment'
import { PhaseBar, usePhaseName } from './PhaseBar'

// Qué programa sigue un atleta y en qué semana va. Con href dice también de quién es.
export const EnrollmentRow = ({ enrollment: e, today, name, isSaving, href, onEnd, children }: { enrollment: EnrollmentInterface; today: string; name: string; isSaving: boolean; href?: string; onEnd?: () => Promise<unknown>; children?: ReactNode }) => {
  const t = useTranslations('enrollments')
  const nameOf = usePhaseName()
  const week = weekOfEnrollment(e, today)
  const phase = e.phases[week - 1]
  const lower = (day: string) => shortDay(day).toLowerCase()
  const pause = pauseOf(e, today)
  const left = daysBetween(today, e.end)
  const paused = pause && t(`paused.${pause}`, { from: lower(e.pausedFrom!), until: e.pausedUntil ? lower(e.pausedUntil) : '' })
  const text = week ? `${t('week', { week, weeks: e.phases.length })}${phase ? ` · ${nameOf(phase)}` : ''}` : t('startsOn', { date: lower(e.start) })
  return (
    <li className="grid items-center gap-x-5 gap-y-3 border-t border-surface px-5 py-4 first:border-t-0 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_auto]">
      <div className="flex min-w-0 items-center gap-3">{href && <Avatar name={name} />}<div className="min-w-0">{href && <Link href={href} className="flex min-h-6 items-center font-bold break-words hover:underline">{name}</Link>}<span className={`block break-words ${href ? 'text-mute' : 'font-bold'}`}>{e.title}</span><span className="flex flex-wrap gap-1.5">{!e.isMain && <Badge>{t('addon')}</Badge>}{paused && <Badge tone={pause === 'open' ? 'warn' : 'plain'}>{paused}</Badge>}</span>{e.goal && <span className="block text-[14px] leading-5 text-mute">{t('goal.line', { goal: e.goal.name, date: lower(e.goal.date) })}</span>}</div></div>
      <PhaseBar phases={e.phases} current={week} text={`${text}. ${isOpenPause(e) ? t('paused.noEnd') : week && left <= 7 ? t('endsIn', { count: left }) : t('until', { date: lower(e.end) })}`} />
      <div className="flex flex-wrap items-center gap-2 md:justify-end">{children}{onEnd && <ConfirmButton small label={t('end')} title={t('endTitle', { title: e.title })} text={t('endText', { name })} busy={isSaving} onConfirm={onEnd} />}</div>
    </li>
  )
}
