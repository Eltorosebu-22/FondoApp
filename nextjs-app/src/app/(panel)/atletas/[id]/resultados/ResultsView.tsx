'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import { useTechniqueStore } from '@/packages/hooks/useStore/useTechniqueStore'
import type { LogInterface } from '@/packages/types/AthleteDetailInterface'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { TechniqueInterface } from '@/packages/types/TechniqueInterface'
import { BodyMap } from '@/packages/ui/BodyMap'
import { Badge, Card, EmptyState } from '@/packages/ui/Layout'
import { relativeDay } from '@/packages/utils/dates'
import { resultRows } from '@/packages/utils/results'
import { firstName } from '@/packages/utils/text'
import { durationText } from '@/packages/utils/workout'
import { TechniqueNote } from './TechniqueNote'

const GRID = 'sm:grid sm:grid-cols-[1.2fr_1fr_1.2fr] sm:gap-x-4'

// `activeName`: null si está congelado; ahí solo se lee.
type Props = { logs: LogInterface[]; technique: TechniqueInterface; activeName: string | null; today: string; units: UnitsInterface }

export const ResultsView = ({ logs, technique, activeName, today, units }: Props) => {
  const t = useTranslations('athlete.results')
  const { hasPlan } = useSessionStore()
  const store = useTechniqueStore(technique)
  const [id, setId] = useState(logs[0]?.id)
  const log = logs.find((l) => l.id === id) ?? logs[0]
  if (!log) return <EmptyState title={t('empty')} text={t('emptyText')} />
  const felt = Object.entries(log.felt).sort((a, b) => b[1] - a[1])
  const rows = resultRows(log, units)
  // Si el ejercicio sale dos veces en la rutina, el apunte va en la primera.
  const first = new Map([...rows].reverse().map((r) => [r.exerciseId, r.key]))
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[280px_minmax(0,1fr)]">
      <div role="group" aria-label={t('list')} className="flex gap-2 overflow-x-auto xl:max-h-[70vh] xl:flex-col xl:overflow-y-auto">
        {logs.map((l) => (
          <button key={l.id} type="button" aria-pressed={l.id === log.id} onClick={() => setId(l.id)} className={`flex shrink-0 items-center gap-3 rounded-[20px] border-2 px-4 py-3 text-left ${l.id === log.id ? 'border-link bg-surface' : 'border-surface bg-bg hover:bg-outline-over'}`}>
            <span className="min-w-0 flex-1"><strong className="block break-words">{l.title}</strong><span className="text-mute">{relativeDay(l.day, today)}, {l.minutes} min</span></span>{l.rpe && <span className="rounded-full bg-bg px-2.5 py-0.5 text-[14px] leading-5 font-semibold">{t('short', { value: l.rpe })}</span>}
          </button>
        ))}
      </div>
      <Card title={log.title} note={`${relativeDay(log.day, today)}, ${log.minutes} min`} action={<Badge tone={log.items.length < log.itemsTotal ? 'warn' : 'ok'}>{t('doneOf', { done: log.items.length, total: log.itemsTotal })}</Badge>}>
        <div className="grid items-start gap-6 min-[1200px]:grid-cols-[minmax(0,1fr)_280px]"><div className="min-w-0">
        <div aria-hidden="true" className={`hidden border-t border-surface py-2 font-semibold text-mute ${GRID}`}><span>{t('exercise')}</span><span>{t('asked')}</span><span>{t('did')}</span></div>
        {rows.map((row) => (
          <div key={row.key} className={`border-t border-surface py-3 ${GRID}`}>
            <strong className="block">{row.name}</strong>
            <span className="block text-mute"><span className="sm:sr-only">{t('asked')}: </span>{row.asked || t('notSaid')}</span>
            <span className="block"><span className="text-mute sm:sr-only">{t('did')}: </span>
              {row.done === null ? <span className="text-warn-ink">{t('skipped')}</span> : row.done.length ? row.done.map((line, i) => <span key={i} className="block tabular-nums">{line}</span>) : t('noSets')}
              {row.trend && <span className={`block text-[14px] font-semibold ${row.trend === 'up' ? 'text-ok-ink' : 'text-warn-ink'}`}>{t(row.trend)}</span>}
            </span>
            {row.exerciseId && first.get(row.exerciseId) === row.key && <TechniqueNote key={`${log.id}-${row.key}`} exerciseId={row.exerciseId} exercise={row.name} name={firstName(activeName ?? '')} today={today} canEdit={hasPlan && activeName !== null} store={store} />}
          </div>
        ))}
        {log.scores.map((s) => <p key={s.block_key} className="border-t border-surface py-3"><strong>{s.name}: </strong>{[s.rounds !== undefined && t('rounds', { count: s.rounds }), s.reps !== undefined && `${s.reps} reps`, s.duration_ms !== undefined && durationText(s.duration_ms)].filter(Boolean).join(', ')}</p>)}
        {log.notes && <div className="mt-2 rounded-[20px] bg-soft p-4"><strong>{t('note')}</strong><p className="break-words whitespace-pre-line">{log.notes}</p></div>}
        </div>
        <div className="flex flex-col gap-4">
          <div><h3 className="pb-2 font-bold">{t('felt')}</h3>
            {felt.length ? <><BodyMap label={t('felt')} levels={log.felt} /><ul className="pt-3">{felt.map(([zone, level]) => <li key={zone} className="flex justify-between py-1"><span>{t(`zones.${zone as 'chest'}`)}</span><strong>{t(`levels.${level as 1}`)}</strong></li>)}</ul></> : <p className="text-mute">{t('noFelt')}</p>}
          </div>
          <div className="rounded-[20px] bg-soft p-4"><h3 className="font-semibold">{t('effort')}</h3><p className="wide text-[34px] leading-10">{log.rpe ?? '–'}</p><p className="text-mute">{t(log.rpe ? 'ten' : 'noEffort')}</p></div>
        </div></div>
      </Card>
    </div>
  )
}
