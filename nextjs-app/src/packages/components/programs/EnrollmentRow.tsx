import Link from 'next/link'
import { useTranslations } from 'next-intl'
import type { EnrollmentInterface } from '@/packages/types/EnrollmentInterface'
import { Avatar, Badge } from '@/packages/ui/Layout'
import { ConfirmButton } from '@/packages/ui/ConfirmButton'
import { shortDay } from '@/packages/utils/dates'
import { weekOfEnrollment } from '@/packages/utils/enrollment'
import { PhaseBar, usePhaseName } from './PhaseBar'

// Qué programa sigue un atleta y en qué semana va. Con href dice también de quién es.
export const EnrollmentRow = ({ enrollment: e, today, name, isSaving, href, onEnd }: { enrollment: EnrollmentInterface; today: string; name: string; isSaving: boolean; href?: string; onEnd?: () => Promise<unknown> }) => {
  const t = useTranslations('enrollments')
  const nameOf = usePhaseName()
  const week = weekOfEnrollment(e, today)
  const phase = e.phases[week - 1]
  const text = week ? `${t('week', { week, weeks: e.phases.length })}${phase ? ` · ${nameOf(phase)}` : ''}` : t('startsOn', { date: shortDay(e.start).toLowerCase() })
  return (
    <li className="grid items-center gap-x-5 gap-y-3 border-t border-surface px-5 py-4 first:border-t-0 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_auto]">
      <div className="flex min-w-0 items-center gap-3">{href && <Avatar name={name} />}<div className="min-w-0">{href && <Link href={href} className="flex min-h-6 items-center font-bold break-words hover:underline">{name}</Link>}<span className={`block break-words ${href ? 'text-mute' : 'font-bold'}`}>{e.title}</span>{!e.isMain && <Badge>{t('addon')}</Badge>}</div></div>
      <PhaseBar phases={e.phases} current={week} text={`${text}. ${t('until', { date: shortDay(e.end).toLowerCase() })}`} />
      {onEnd && <ConfirmButton small label={t('end')} title={t('endTitle', { title: e.title })} text={t('endText', { name })} busy={isSaving} onConfirm={onEnd} />}
    </li>
  )
}
