'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { LogInterface } from '@/packages/types/AthleteDetailInterface'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import { BodyMap } from '@/packages/ui/BodyMap'
import { Badge, Card, EmptyState } from '@/packages/ui/Layout'
import { relativeDay } from '@/packages/utils/dates'
import { resultRows } from '@/packages/utils/results'
import { durationText } from '@/packages/utils/workout'

const GRID = 'sm:grid sm:grid-cols-[1.2fr_1fr_1.2fr] sm:gap-4'

export const ResultsView = ({ logs, today, units }: { logs: LogInterface[]; today: string; units: UnitsInterface }) => {
  const t = useTranslations('athlete.results')
  const [id, setId] = useState(logs[0]?.id)
  const log = logs.find((l) => l.id === id) ?? logs[0]
  if (!log) return <EmptyState title={t('empty')} text={t('emptyText')} />
  const felt = Object.entries(log.felt).sort((a, b) => b[1] - a[1])
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[260px_minmax(0,1fr)_320px]">
      <div role="group" aria-label={t('list')} className="flex gap-2 overflow-x-auto xl:max-h-[70vh] xl:flex-col xl:overflow-y-auto">
        {logs.map((l) => (
          <button key={l.id} type="button" aria-pressed={l.id === log.id} onClick={() => setId(l.id)} className={`shrink-0 rounded-[20px] border-2 px-4 py-3 text-left ${l.id === log.id ? 'border-primary bg-surface' : 'border-surface'}`}>
            <strong className="block">{l.title}</strong><span className="text-mute">{relativeDay(l.day, today)}, {l.minutes} min</span>
          </button>
        ))}
      </div>
      <Card title={log.title} note={`${relativeDay(log.day, today)}, ${log.minutes} min`} action={<Badge tone={log.items.length < log.itemsTotal ? 'warn' : 'ok'}>{t('doneOf', { done: log.items.length, total: log.itemsTotal })}</Badge>}>
        <div aria-hidden="true" className={`hidden border-t border-surface py-2 font-semibold text-mute ${GRID}`}><span>{t('exercise')}</span><span>{t('asked')}</span><span>{t('did')}</span></div>
        {resultRows(log, units).map((row) => (
          <div key={row.key} className={`border-t border-surface py-3 ${GRID}`}>
            <strong className="block">{row.name}</strong>
            <span className="block text-mute"><span className="sm:sr-only">{t('asked')}: </span>{row.asked || t('notSaid')}</span>
            <span className="block"><span className="text-mute sm:sr-only">{t('did')}: </span>
              {row.done === null ? <span className="text-warn-ink">{t('skipped')}</span> : row.done.length ? row.done.map((line, i) => <span key={i} className="block tabular-nums">{line}</span>) : t('noSets')}
              {row.trend && <span className={`block text-[14px] font-semibold ${row.trend === 'up' ? 'text-ok-ink' : 'text-warn-ink'}`}>{t(row.trend)}</span>}
            </span>
          </div>
        ))}
        {log.scores.map((s) => <p key={s.block_key} className="border-t border-surface py-3"><strong>{s.name}: </strong>{[s.rounds !== undefined && t('rounds', { count: s.rounds }), s.reps !== undefined && `${s.reps} reps`, s.duration_ms !== undefined && durationText(s.duration_ms)].filter(Boolean).join(', ')}</p>)}
      </Card>
      <div className="flex flex-col gap-4">
        <Card title={t('effort')}><p className="wide text-[30px] leading-9">{log.rpe ? t('ofTen', { value: log.rpe }) : t('noEffort')}</p></Card>
        {log.notes && <Card title={t('note')}><p className="break-words whitespace-pre-line">{log.notes}</p></Card>}
        <Card title={t('felt')}>
          {felt.length ? <><BodyMap label={t('felt')} levels={log.felt} /><ul className="pt-3">{felt.map(([zone, level]) => <li key={zone} className="flex justify-between py-1"><span>{t(`zones.${zone as 'chest'}`)}</span><strong>{t(`levels.${level as 1}`)}</strong></li>)}</ul></> : <p className="text-mute">{t('noFelt')}</p>}
        </Card>
      </div>
    </div>
  )
}
