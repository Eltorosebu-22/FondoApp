'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Fragment, useState, type ReactNode } from 'react'
import { useCalendarStore } from '@/packages/hooks/useStore/useCalendarStore'
import { phaseTone, usePhaseName } from '@/packages/components/programs/PhaseBar'
import type { CalendarInterface } from '@/packages/types/CalendarInterface'
import type { EnrollmentInterface } from '@/packages/types/EnrollmentInterface'
import { Button } from '@/packages/ui/Button'
import { ConfirmButton } from '@/packages/ui/ConfirmButton'
import { Icon } from '@/packages/ui/Icon'
import { addDays, dayMonth, daysFrom, inDay, longDay, shortDay, weekdayName, weekdayOf } from '@/packages/utils/dates'
import { AddWorkouts, type PlanForm } from './AddWorkouts'
import { repeatDays } from '@/packages/utils/calendar'
import { isOpenPause, weeksByDay } from '@/packages/utils/enrollment'

const ARROW = 'inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-surface text-link hover:bg-surface-over active:bg-surface-down'
const TONES = { completed: 'bg-ok text-ok-ink', missed: 'bg-warn text-warn-ink', next: 'bg-surface text-ink' }

type Props = {
  initial: CalendarInterface; canEdit: boolean; isAdding: boolean
  base: string // a dónde llevan las flechas; termina en ? o &
  programs?: EnrollmentInterface[]
  panel?: ReactNode // ocupa el lugar de «Agregar rutinas»
  onAdd?: () => void
}
// Cinco semanas de una persona. La usan su ficha y Calendario.
export const AthleteMonth = ({ initial, canEdit, isAdding, base, programs = [], panel, onAdd }: Props) => {
  const t = useTranslations('calendar')
  const router = useRouter()
  const { calendar, isSaving, startApply } = useCalendarStore(initial)
  const { from, days, today, assignments, workouts, busy, paused } = calendar
  const athlete = calendar.athletes[0]
  const [picked, setPicked] = useState<string | null>(null)
  const [form, setForm] = useState<PlanForm | null>(isAdding && canEdit && workouts.length ? { workoutId: workouts[0].id, from: today, weekdays: [weekdayOf(today)], weeks: 4 } : null)
  const dates = daysFrom(from, days)
  const current = assignments.find((a) => a.id === picked)
  const preview = form ? repeatDays(form.from, form.weekdays, form.weeks).filter((day) => !busy.includes(day)) : []
  if (panel && form) setForm(null)
  const nameOf = usePhaseName()
  const p = useTranslations('enrollments')
  const main = programs.find((e) => e.isMain)
  const weeks = main ? weeksByDay(main) : new Map<string, number>()
  // El título de cada semana: en cuál va del programa principal, o que está en pausa.
  const titleOf = (row: string[]) => {
    const day = row.find((d) => weeks.has(d))
    if (main && day) { const n = weeks.get(day)!; const phase = main.phases[n - 1]; return { text: `${p('week', { week: n, weeks: main.phases.length })}${phase ? ` · ${nameOf(phase)}` : ''}`, css: phaseTone(phase) } }
    const isPaused = main?.pausedFrom && row[6] >= main.pausedFrom && (isOpenPause(main) || row[0] < main.pausedUntil!)
    return isPaused ? { text: p('paused.week'), css: 'bg-off text-off-ink' } : null
  }
  const last = busy.at(-1)

  const open = (day: string) => { onAdd?.(); setPicked(null); setForm({ workoutId: form?.workoutId ?? workouts[0]?.id ?? '', from: day, weekdays: [weekdayOf(day)], weeks: form?.weeks ?? 4 }) }
  // Se quita de la dirección para que el botón del encabezado lo pueda volver a abrir.
  const close = () => { setForm(null); if (isAdding) router.replace(`${base}desde=${from}`, { scroll: false }) }
  const act = async (changes: Parameters<typeof startApply>[0], done?: string) => { if (await startApply(changes, done)) setPicked(null) }

  return (
    <div className={`grid items-start gap-6 ${form || panel ? 'grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px]' : 'grid-cols-1'}`}>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`${base}desde=${addDays(from, -14)}`} aria-label={t('before')} title={t('before')} className={ARROW}><Icon name="left" /></Link>
          <h2 className="min-w-44 text-center">{t('span', { from: dayMonth(from), to: dayMonth(dates[days - 1]) })}</h2>
          <Link href={`${base}desde=${addDays(from, 14)}`} aria-label={t('after')} title={t('after')} className={ARROW}><Icon name="right" /></Link>
          <p className="ml-auto">{last ? t('until', { date: shortDay(last).toLowerCase() }) : t('noNext')}</p>
          {onAdd && workouts.length > 0 && <Button small icon="plus" onClick={() => open(today)}>{t('addTitle')}</Button>}
        </div>
        {canEdit && !workouts.length && <p className="pb-3 text-mute">{t('noWorkouts')} <Link href="/rutinas" className="font-semibold text-link underline underline-offset-4">{t('goWorkouts')}</Link></p>}
        <div className="overflow-x-auto rounded-card border border-surface bg-bg">
          <div className="grid min-w-[560px] grid-cols-7">
            {dates.slice(0, 7).map((day) => <span key={day} className="bg-soft py-3 text-center font-semibold">{weekdayName(day)}</span>)}
            {Array.from({ length: days / 7 }, (_, i) => dates.slice(i * 7, i * 7 + 7)).map((row) => { const title = titleOf(row); return <Fragment key={row[0]}>
              {title && <p className={`col-span-7 border-t border-surface px-3 py-0.5 text-[14px] leading-5 font-semibold ${title.css}`}>{title.text}</p>}
              {row.map((day) => {
              const items = assignments.filter((a) => a.date === day)
              const past = day < today
              const planned = preview.includes(day)
              return (
                <div key={day} className={`min-h-[92px] border-t border-l border-surface p-1.5 text-right first:border-l-0 ${past ? 'bg-soft' : ''}`}>
                  {canEdit && !past && workouts.length > 0
                    ? <button type="button" aria-label={t('addOn', { day: inDay(day) })} onClick={() => open(day)} className={`mb-1 inline-flex size-8 items-center justify-center rounded-full font-semibold hover:bg-surface ${day === today ? 'bg-now text-night' : ''}`}>{Number(day.slice(8))}</button>
                    : <span className="mb-1 inline-flex size-8 items-center justify-center text-mute">{Number(day.slice(8))}</span>}
                  {items.map((a) => {
                    const look = a.status === 'completed' ? 'completed' : past ? 'missed' : 'next'
                    const text = <><strong className="block break-words">{a.title}</strong>{look !== 'next' ? t(look) : a.status === 'in_progress' ? t('doing') : a.isCustom && t('custom')}</>
                    const css = `mb-1 block w-full rounded-xl border-2 px-2 py-1 text-left text-[14px] leading-5 ${TONES[look]} ${picked === a.id ? 'border-link' : 'border-transparent'}`
                    return canEdit && look === 'next' && a.status === 'scheduled'
                      ? <button key={a.id} type="button" aria-pressed={picked === a.id} onClick={() => { setPicked(a.id); setForm(null) }} className={css}>{text}</button>
                      : <span key={a.id} className={css}>{text}</span>
                  })}
                  {planned && <span className="block rounded-xl border-2 border-now bg-note px-2 py-1 text-left text-[14px] leading-5"><strong className="block break-words">{workouts.find((w) => w.id === form?.workoutId)?.title}</strong>{t('toAdd')}</span>}
                  {paused.filter((a) => a.date === day).map((a) => <span key={a.id} className="mb-1 block rounded-xl border-2 border-dashed border-edge bg-off px-2 py-1 text-left text-[14px] leading-5 text-off-ink"><strong className="block break-words">{a.title}</strong>{t('paused')}</span>)}
                </div>
              )
              })}</Fragment> })}
          </div>
        </div>
        {current && (
          <div className="flex flex-wrap items-center gap-2.5 rounded-card border-2 border-link bg-bg p-4">
            <div className="min-w-0 flex-1 basis-48"><strong>{current.title}</strong><p className="text-mute">{longDay(current.date)}</p></div>
            <Button small tone="quiet" busy={isSaving} disabled={current.date <= today} onClick={() => act([{ op: 'move', id: current.id, date: addDays(current.date, -1) }])}>{t('dayBefore')}</Button>
            <Button small tone="quiet" busy={isSaving} onClick={() => act([{ op: 'move', id: current.id, date: addDays(current.date, 1) }])}>{t('dayAfter')}</Button>
            <Link href={`/atletas/${athlete.id}/entrenamientos/${current.id}`} className="inline-flex min-h-11 items-center rounded-full border-2 border-link px-4 font-bold text-link">{t('adjust')}</Link>
            <ConfirmButton small label={t('remove')} title={t('removeTitle')} text={t('removeText', { title: current.title, name: athlete.name })} busy={isSaving} onConfirm={() => act([{ op: 'cancel', id: current.id }], t('removed'))} />
          </div>
        )}
      </div>
      {panel}
      {form && !panel && <AddWorkouts form={form} days={preview} calendar={calendar} isSaving={isSaving} onForm={(next) => (next ? setForm(next) : close())} onApply={async (changes) => { if (await startApply(changes, t('added', { count: changes.length }))) close() }} />}
    </div>
  )
}
