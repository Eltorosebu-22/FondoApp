'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState, type DragEvent } from 'react'
import { useCalendarStore } from '@/packages/hooks/useStore/useCalendarStore'
import type { CalendarChange } from '@/packages/supabase/services/apiDelivery'
import type { CalendarInterface } from '@/packages/types/CalendarInterface'
import { Button, ButtonLink, IconButton } from '@/packages/ui/Button'
import { SearchField } from '@/packages/ui/Field'
import { Avatar, EmptyState, PageHeader } from '@/packages/ui/Layout'
import { add, moveTo, remove, withChanges, type Cell } from '@/packages/utils/calendar'
import { addDays, dayMonth, daysFrom, inDay, longDay, weekdayName } from '@/packages/utils/dates'
import { firstName, matches } from '@/packages/utils/text'
import { RepeatWeek } from './components/RepeatWeek'

export const CalendarClient = ({ initial, picked }: { initial: CalendarInterface; picked: string | null }) => {
  const t = useTranslations('calendar')
  const { calendar, isSaving, notify, startApply } = useCalendarStore(initial)
  const { from, today, athletes, workouts, assignments } = calendar
  const [changes, setChanges] = useState<CalendarChange[]>([])
  const [routine, setRoutine] = useState(workouts.some((w) => w.id === picked) ? picked : null)
  const [selected, setSelected] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [repeating, setRepeating] = useState(false)
  const days = daysFrom(from, 7)
  const cells = withChanges(assignments, changes, (id) => workouts.find((w) => w.id === id)?.title ?? '')
  const current = cells.find((c) => c.id === selected)
  const isFree = (athleteId: string, day: string) => cells.filter((c) => c.athleteId === athleteId && c.date === day).length < 3
  const isEditable = (c: Cell) => c.status === 'scheduled' && c.date >= today && athletes.some((a) => a.id === c.athleteId)

  const place = (athleteId: string, day: string, workoutId: string) => {
    if (day < today) return notify(t('pastDay'))
    if (!isFree(athleteId, day)) return notify(t('full'))
    setChanges([...changes, add(athleteId, workoutId, day)])
  }
  const tap = (athleteId: string, day: string) => {
    if (!routine) return notify(t('pickFirst'))
    const same = cells.find((c) => c.athleteId === athleteId && c.date === day && c.workoutId === routine && c.pending)
    if (same) setChanges(remove(changes, same.id))
    else place(athleteId, day, routine)
  }
  const drop = (event: DragEvent, athleteId: string, day: string) => {
    event.preventDefault()
    const [kind, id] = event.dataTransfer.getData('text/plain').split(':')
    if (kind === 'rutina') return place(athleteId, day, id)
    const cell = cells.find((c) => c.id === id)
    if (kind !== 'puesta' || !cell || (cell.athleteId === athleteId && cell.date === day)) return
    if (cell.athleteId !== athleteId) return place(athleteId, day, cell.workoutId)
    if (day < today || !isFree(athleteId, day)) return notify(t(day < today ? 'pastDay' : 'full'))
    setChanges(moveTo(changes, id, day))
  }
  const everyone = (cell: Cell) => {
    const more = athletes.filter((a) => isFree(a.id, cell.date) && !cells.some((c) => c.athleteId === a.id && c.date === cell.date && c.workoutId === cell.workoutId))
    setChanges([...changes, ...more.map((a) => add(a.id, cell.workoutId, cell.date))])
    setSelected(null)
  }
  const apply = async () => { if (await startApply(changes)) { setChanges([]); setSelected(null) } }

  if (!athletes.length) return <><PageHeader title={t('title')} /><EmptyState title={t('noAthletes')} text={t('noAthletesText')} action={<ButtonLink href="/atletas">{t('goAthletes')}</ButtonLink>} /></>
  return (
    <>
      <PageHeader
        title={t('weekOf', { from: dayMonth(from), to: dayMonth(days[6]) })} note={t('hint')}
        actions={<>
          <Link aria-label={t('before')} href={`/calendario?semana=${addDays(from, -7)}`} className="inline-flex min-h-12 items-center rounded-full bg-surface px-5 font-bold">{t('before')}</Link>
          <Link aria-label={t('after')} href={`/calendario?semana=${addDays(from, 7)}`} className="inline-flex min-h-12 items-center rounded-full bg-surface px-5 font-bold">{t('after')}</Link>
          <Button tone="outline" icon="repeat" disabled={!assignments.length || changes.length > 0} onClick={() => setRepeating(true)}>{t('repeat')}</Button>
        </>}
      />
      <div className="grid items-start gap-6 min-[1500px]:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="flex min-w-0 flex-col gap-3">
          <h2>{t('yours')}</h2><p className="text-[14px] leading-5 text-mute">{t('yoursText')}</p>
          <SearchField label={t('search')} value={query} onSearch={setQuery} />
          <ul className="flex gap-2 overflow-x-auto min-[1500px]:max-h-[60vh] min-[1500px]:flex-col min-[1500px]:overflow-y-auto">
            {workouts.filter((w) => matches(w.title, query)).map((w) => (
              <li key={w.id} className="shrink-0"><button type="button" draggable aria-pressed={routine === w.id} onDragStart={(e) => e.dataTransfer.setData('text/plain', `rutina:${w.id}`)} onClick={() => { setRoutine(routine === w.id ? null : w.id); setSelected(null) }} className={`w-full cursor-grab rounded-[20px] border-2 px-4 py-2.5 text-left ${routine === w.id ? 'border-primary bg-surface' : 'border-surface'}`}><strong className="block">{w.title}</strong>{w.minutes && <span className="text-[14px] text-mute">{w.minutes} min</span>}</button></li>
            ))}
          </ul>
          {!workouts.length && <ButtonLink small href="/rutinas">{t('goWorkouts')}</ButtonLink>}
        </aside>
        <div className="overflow-x-auto rounded-card border border-surface">
          <table className="w-full min-w-[860px] table-fixed border-collapse">
            <thead><tr className="bg-soft text-left"><th scope="col" className="sticky left-0 z-10 w-40 bg-soft px-4 py-3 font-semibold text-mute">{t('athlete')}</th>{days.map((d) => <th key={d} scope="col" className="px-1 py-3 text-center font-semibold"><span className={`rounded-full px-2.5 py-1 ${d === today ? 'bg-now text-night' : 'text-mute'}`}>{weekdayName(d)} {Number(d.slice(8))}</span></th>)}</tr></thead>
            <tbody>
              {athletes.map((a) => (
                <tr key={a.id} className="border-t border-surface">
                  <th scope="row" className="sticky left-0 z-10 bg-bg px-3 text-left"><Link href={`/atletas/${a.id}/entrenamientos`} className="flex items-center gap-2.5"><Avatar name={a.name} size={36} /><span className="min-w-0 break-words">{a.name}</span></Link></th>
                  {days.map((d) => (
                    <td key={d} onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, a.id, d)} className={`h-24 border-l border-surface p-1 align-top ${d < today ? 'bg-soft' : ''}`}>
                      <div className="flex h-full min-h-[86px] flex-col gap-1">
                        {cells.filter((c) => c.athleteId === a.id && c.date === d).map((c) => {
                          const look = c.pending ? 'border-dashed border-now bg-now/25' : c.status === 'completed' ? 'border-transparent bg-ok text-ok-ink' : d < today ? 'border-transparent bg-warn text-warn-ink' : 'border-transparent bg-surface'
                          const css = `w-full truncate rounded-xl border-2 px-2 py-1 text-left text-[14px] leading-5 font-semibold ${look} ${selected === c.id ? 'outline-3 outline-primary' : ''}`
                          return isEditable(c)
                            ? <button key={c.id} type="button" title={c.title} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', `puesta:${c.id}`)} aria-pressed={selected === c.id} onClick={() => { setSelected(selected === c.id ? null : c.id); setRoutine(null) }} className={css}>{c.title}</button>
                            : <span key={c.id} title={c.title} className={css}>{c.title}<span className="sr-only">, {c.status === 'completed' ? t('completed') : t('missed')}</span></span>
                        })}
                        {d >= today && <button type="button" aria-label={t('put', { name: a.name, day: inDay(d) })} onClick={() => tap(a.id, d)} className="min-h-6 flex-1 rounded-xl hover:bg-surface" />}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {(current || changes.length > 0) && (
        <div role="region" aria-label={t('changes')} className="on-night sticky bottom-4 z-20 flex flex-wrap items-center gap-2.5 rounded-card bg-night px-6 py-4 text-white">
          {current ? (
            <><div className="min-w-0 flex-1 basis-48"><strong>{current.title}</strong><p className="opacity-80">{athletes.find((a) => a.id === current.athleteId)?.name}, {longDay(current.date)}</p></div>
              {athletes.length > 1 && <Button small tone="quiet" onClick={() => everyone(current)}>{t('everyone')}</Button>}
              {!current.pending && <ButtonLink small tone="quiet" href={`/atletas/${current.athleteId}/entrenamientos/${current.id}`}>{t('adjustFor', { name: firstName(athletes.find((a) => a.id === current.athleteId)?.name ?? '') })}</ButtonLink>}
              <Button small tone="quiet" onClick={() => { setChanges(remove(changes, current.id)); setSelected(null) }}>{t('remove')}</Button>
              <IconButton icon="close" label={t('close')} onClick={() => setSelected(null)} className="text-white! hover:bg-white/10!" /></>
          ) : (
            <><strong className="flex-1">{t('pendingChanges', { count: changes.length })}</strong><Button tone="quiet" onClick={() => setChanges([])}>{t('discard')}</Button><button type="button" disabled={isSaving} onClick={apply} className="min-h-12 rounded-full bg-now px-6 text-[17px] font-bold text-night disabled:opacity-55">{t('apply')}</button></>
          )}
        </div>
      )}
      <RepeatWeek open={repeating} onClose={() => setRepeating(false)} calendar={calendar} isSaving={isSaving} onApply={(list) => startApply(list, t('repeated'))} />
    </>
  )
}
