'use client'

import { useTranslations } from 'next-intl'
import { disciplineIcon } from '@/packages/constants/disciplines'
import type { AssignmentInterface, LogInterface, MaxInterface } from '@/packages/types/AthleteDetailInterface'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import { ButtonLink } from '@/packages/ui/Button'
import { IconTile } from '@/packages/ui/IconTile'
import { Badge, Card } from '@/packages/ui/Layout'
import { Stat } from '@/packages/ui/Stat'
import { monthYear, mondayOf, relativeDay, shortDay } from '@/packages/utils/dates'
import { percent } from '@/packages/utils/text'
import { weightText } from '@/packages/utils/workout'

type Props = { athleteId: string; today: string; from: string; units: UnitsInterface; assignments: AssignmentInterface[]; logs: LogInterface[]; maxes: MaxInterface[]; disciplines: Record<string, string> }
const ROW = 'flex items-center gap-3.5 border-t border-surface py-3'

export const SummaryView = ({ athleteId, today, from, units, assignments, logs, maxes, disciplines }: Props) => {
  const t = useTranslations('athlete.summary')
  const base = `/atletas/${athleteId}`
  // Mismas 4 semanas completas que usa el análisis.
  const past = assignments.filter((a) => a.date < mondayOf(today))
  const done = past.filter((a) => a.status === 'completed').length
  const efforts = logs.filter((l) => l.day >= from && l.day < mondayOf(today) && l.rpe).map((l) => l.rpe as number)
  const next = assignments.filter((a) => a.date >= today && a.status !== 'completed')
  const lift = maxes[0]
  const history = lift ? maxes.filter((m) => m.exerciseId === lift.exerciseId) : []
  const first = history.at(-1)
  const gain = lift && first ? lift.grams - first.grams : 0
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label={t('completion')} value={past.length ? `${percent(done, past.length)}%` : t('none')} note={past.length ? t('completionNote', { done, total: past.length }) : t('noData')} />
        <Stat label={t('effort')} value={efforts.length ? String(Math.round((efforts.reduce((a, b) => a + b, 0) / efforts.length) * 10) / 10) : t('none')} note={t('effortNote')} />
        <Stat label={lift?.name ?? t('max')} value={lift ? weightText(lift.grams, units.weight) : t('none')} note={!lift ? t('maxEmpty') : history.length > 1 && first ? t('maxGain', { gain: `${gain >= 0 ? '+' : '−'}${weightText(Math.abs(gain), units.weight)}`, date: monthYear(first.day) }) : t('maxNote')} />
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card title={t('next')} action={<ButtonLink small tone="text" href={`${base}/entrenamientos`}>{t('all')}</ButtonLink>}>
          {next.slice(0, 4).map((a) => <div key={a.id} className={ROW}><IconTile name={disciplineIcon(disciplines[a.workoutId])} /><span className="min-w-0"><strong className="block break-words">{a.title}</strong><span className="text-mute">{shortDay(a.date)}{a.minutes ? `, ${a.minutes} min` : ''}</span></span></div>)}
          <p className={next.length ? 'mt-1 rounded-[18px] bg-note px-4 py-3' : 'text-mute'}>{next.length ? t('until', { date: shortDay(next.at(-1)!.date).toLowerCase() }) : t('noNext')}</p>
        </Card>
        <Card title={t('last')} action={<ButtonLink small tone="text" href={`${base}/resultados`}>{t('all')}</ButtonLink>}>
          {logs.slice(0, 4).map((l) => <div key={l.id} className={ROW}><IconTile name={disciplineIcon(l.workoutId ? disciplines[l.workoutId] : undefined)} /><span className="min-w-0 flex-1"><strong className="block break-words">{l.title}</strong><span className="text-mute">{relativeDay(l.day, today)}, {l.minutes} min</span></span>{l.rpe && <Badge>{t('rpe', { value: l.rpe })}</Badge>}</div>)}
          {!logs.length && <p className="text-mute">{t('noLast')}</p>}
        </Card>
      </div>
    </>
  )
}
