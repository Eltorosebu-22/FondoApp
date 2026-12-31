'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { CalendarInterface } from '@/packages/types/CalendarInterface'
import type { EnrollmentInterface, MoveEnd } from '@/packages/types/EnrollmentInterface'
import { Button } from '@/packages/ui/Button'
import { RadioCards, Switch, TextField } from '@/packages/ui/Field'
import { Note } from '@/packages/ui/Note'
import { Segmented } from '@/packages/ui/Segmented'
import { Stepper } from '@/packages/ui/Stepper'
import { addDays, daysBetween, inDay, isDay, shortDay } from '@/packages/utils/dates'
import { MAX_PER_DAY, pauseOf, previewShift, WARN_PER_DAY } from '@/packages/utils/enrollment'

export type ShiftKind = 'move' | 'pause' | 'resume'
const MOST_DAYS = 180 // tope de delivery.move_program
export interface ShiftForm { picked: EnrollmentInterface[]; from: string; days: number; until: string | null; end: MoveEnd; loose: boolean }
type Props = { kind: ShiftKind; first: EnrollmentInterface; enrollments: EnrollmentInterface[]; calendar: CalendarInterface; name: string; isSaving: boolean; onSave: (form: ShiftForm) => void }

// Recorrer, pausar o reanudar. Dice cómo queda antes de confirmar; el coach decide (ADR-079).
export const ShiftPanel = ({ kind, first, enrollments, calendar: { assignments, paused, today }, name, isSaving, onSave }: Props) => {
  const t = useTranslations('enrollments')
  const lower = (day: string) => shortDay(day).toLowerCase()
  // No se puede volver antes de que empiece la pausa.
  const earliest = first.pausedFrom && first.pausedFrom > today ? first.pausedFrom : today
  const [ids, setIds] = useState([first.id])
  const [from, setFrom] = useState(first.start > today ? first.start : today)
  const [days, setDays] = useState(1)
  const [isDated, setIsDated] = useState(true)
  const [back, setBack] = useState(kind === 'resume' ? (first.pausedUntil ?? earliest) : addDays(from, 7))
  const [end, setEnd] = useState<MoveEnd>(first.isEndFixed ? 'keep' : 'extend')
  const [loose, setLoose] = useState(false)
  // Reanudar junta los que se pausaron el mismo día; lo demás, los que no están en pausa.
  const options = enrollments.filter((e) => (kind === 'resume' ? !!pauseOf(e, today) && e.pausedFrom === first.pausedFrom && e.pausedUntil === first.pausedUntil : !pauseOf(e, today)))
  const picked = options.filter((e) => ids.includes(e.id))
  const isOpenPause = kind === 'pause' && !isDated
  const isHidden = kind === 'resume' && !first.pausedUntil
  const since = kind === 'resume' ? (first.pausedUntil ?? first.pausedFrom!) : from
  const shift = kind === 'move' ? days : daysBetween(since, back)
  const next = assignments.filter((a) => a.status === 'scheduled' && a.date >= since)
  const looseOnes = kind === 'resume' ? [] : next.filter((a) => !a.enrollmentId)
  const moving = isHidden ? paused.filter((p) => ids.includes(p.enrollmentId)) : next.filter((a) => (a.enrollmentId ? ids.includes(a.enrollmentId) : loose && kind !== 'resume'))
  const staying = assignments.filter((a) => !moving.some((m) => m.id === a.id))
  const plan = previewShift({ moving, staying, picked, others: enrollments.filter((e) => !ids.includes(e.id)), days: shift, end })
  const isSame = kind === 'resume' && back === first.pausedUntil
  const isValid = picked.length > 0 && (kind !== 'resume' || back >= earliest) && (isOpenPause || (shift !== 0 || isHidden) && Math.abs(shift) <= 366 && (kind !== 'pause' || (shift > 0 && shift <= MOST_DAYS))) && picked.every((e) => since <= e.end || kind === 'resume')
  const isBlocked = !isOpenPause && (!!plan.clash || plan.busiest.total > MAX_PER_DAY)
  const pickDate = (value: string, set: (day: string) => void) => { if (isDay(value)) set(value) }
  const showEnd = !isOpenPause && !(kind === 'resume' && shift <= 0)

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); onSave({ picked, from, days, until: isOpenPause ? null : back, end, loose }) }}>
      <h2 className="hidden xl:block">{t(`${kind}.title`)}</h2>
      <p className="text-mute">{t(`${kind}.text`)}</p>
      {options.length > 1 && (
        <div role="group" aria-label={t('which')} className="flex flex-col gap-2"><strong>{t('which')}</strong>
          <div className="flex flex-wrap gap-2">{options.map((e) => <button key={e.id} type="button" aria-pressed={ids.includes(e.id)} onClick={() => setIds(ids.includes(e.id) ? ids.filter((x) => x !== e.id) : [...ids, e.id])} className={`min-h-11 rounded-full px-4 font-bold break-words ${ids.includes(e.id) ? 'bg-primary text-on-primary' : 'bg-surface hover:bg-surface-over'}`}>{e.title}</button>)}</div>
        </div>
      )}
      {kind !== 'resume' && <TextField label={t('since')} type="date" required min={today} max={addDays(today, 365)} value={from} onChange={(e) => pickDate(e.target.value, (day) => { setFrom(day); if (back <= day) setBack(addDays(day, 7)) })} />}
      {kind === 'move' && <Stepper label={t('move.forward')} value={days} min={1} max={MOST_DAYS} text={t('days', { count: days })} onStep={setDays} />}
      {kind === 'pause' && <Segmented label={t('pause.how')} value={isDated ? 'dated' : 'open'} onPick={(v) => setIsDated(v === 'dated')} options={[{ value: 'dated', label: t('pause.dated') }, { value: 'open', label: t('pause.undated') }]} />}
      {(kind === 'resume' || (kind === 'pause' && isDated)) && <TextField label={t('pause.back')} type="date" required min={kind === 'pause' ? addDays(from, 1) : earliest} max={addDays(today, 365)} value={back} onChange={(e) => pickDate(e.target.value, setBack)} />}
      {showEnd && <RadioCards legend={t('endQuestion')} name="end" value={end} onPick={setEnd} options={[{ value: 'extend', label: t('extend'), text: t('extendText') }, { value: 'keep', label: t('keep'), text: t('keepText') }]} />}
      {looseOnes.length > 0 && <Switch label={t('loose', { count: looseOnes.length })} hint={t(loose ? 'looseOn' : 'looseOff')} checked={loose} onToggle={setLoose} />}
      <div role="status" className="flex flex-col gap-2.5">
        {!picked.length ? <Note tone="warn">{t('pickProgram')}</Note>
          : isSame ? <Note>{t('resume.same')}</Note>
            : !isValid ? <Note tone="warn">{t('badRange')}</Note>
              : isOpenPause ? <Note>{t('pause.openResult', { count: moving.length, name })}</Note>
                : <Note>{t('moves', { count: plan.moved })}{plan.ends.map((x) => <span key={x.enrollment.id} className="block">{picked.length > 1 ? t('endsOne', { title: x.enrollment.title, date: lower(x.end) }) : t('until', { date: lower(x.end) })}</span>)}</Note>}
        {isValid && !isOpenPause && <>
          {plan.dropped > 0 && <Note tone="warn">{t('dropped', { count: plan.dropped })}</Note>}
          {plan.late.map((x) => <Note key={x.enrollment.id} tone="warn">{t('late', { goal: x.enrollment.goal!.name, date: lower(x.enrollment.goal!.date) })}</Note>)}
          {plan.clash && <Note tone="err">{t('clash', { title: plan.clash.title, date: lower(plan.clash.start) })}</Note>}
          {plan.busiest.total >= WARN_PER_DAY && <Note tone={plan.busiest.total > MAX_PER_DAY ? 'err' : 'warn'}>{t(plan.busiest.total > MAX_PER_DAY ? 'over' : 'crowded', { name, total: plan.busiest.total, day: inDay(plan.busiest.date) })}</Note>}
        </>}
      </div>
      <Button type="submit" busy={isSaving} disabled={!isValid || isSame || isBlocked}>{kind === 'move' ? t('move.save', { days }) : t(`${kind}.save`)}</Button>
    </form>
  )
}
