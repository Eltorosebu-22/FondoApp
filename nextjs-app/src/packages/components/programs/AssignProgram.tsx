'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { useProgramPreview } from '@/packages/hooks/useStore/useEnrollmentsStore'
import type { EnrollmentsInterface } from '@/packages/store/slices/enrollments.slice'
import type { EnrollAs, EnrollmentInterface, ProgramPlanInterface } from '@/packages/types/EnrollmentInterface'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { RadioCards, SelectField, TextField } from '@/packages/ui/Field'
import { Note } from '@/packages/ui/Note'
import { Segmented } from '@/packages/ui/Segmented'
import { addDays, inDay, isDay, shortDay, weekdayOf } from '@/packages/utils/dates'
import { isOpenPause, MAX_ADDONS, MAX_PER_DAY, planDates, type WhenInterface } from '@/packages/utils/enrollment'
import { firstName } from '@/packages/utils/text'
import { PhaseBar } from './PhaseBar'

const MAX_ATHLETES = 50
type Props = {
  data: EnrollmentsInterface; picked?: string | null; isSaving: boolean
  athleteId?: string // desde la ficha de un atleta: ya va elegido
  onAssign: (plan: ProgramPlanInterface, athletes: { athleteId: string; as: EnrollAs }[], anchor: string, start: string, goal: EnrollmentInterface['goal']) => Promise<boolean>
}

export const AssignProgram = ({ data: { today, athletes, programs, enrollments }, picked, isSaving, athleteId, onAssign }: Props) => {
  const t = useTranslations('enrollments')
  const [programId, setProgramId] = useState(programs.some((p) => p.id === picked) ? picked! : (programs[0]?.id ?? ''))
  const [chosen, setChosen] = useState<string[]>(athleteId ? [athleteId] : [])
  const [when, setWhen] = useState<WhenInterface>({ mode: 'start', day: today, count: 'week' })
  const [kind, setKind] = useState<'main' | 'addon'>('main')
  const [answers, setAnswers] = useState<Record<string, 'replace' | 'addon'>>({})
  const [goalDate, setGoalDate] = useState('')
  const { state, startPreview } = useProgramPreview()
  const plan = programs.find((p) => p.id === programId)
  const dates = plan ? planDates(plan, when, today) : null

  // Con quién choca el principal se sabe sin preguntar a la base.
  const mainOf = (id: string) => (dates && kind === 'main' ? enrollments.find((e) => e.athleteId === id && e.isMain && e.start <= dates.end && (isOpenPause(e) || e.end >= dates.start)) : undefined)
  const list = chosen.map((id) => ({ athleteId: id, as: kind === 'addon' ? ('addon' as const) : mainOf(id) ? (answers[id] ?? null) : ('main' as const) }))
  const isAnswered = list.every((a) => a.as !== null)
  const key = dates?.isValid && chosen.length ? JSON.stringify([programId, dates.anchor, dates.start, list]) : ''
  useEffect(() => {
    if (!key || !dates) return
    const timer = setTimeout(() => void startPreview(key, list.map((a) => ({ athleteId: a.athleteId, as: a.as ?? 'main' })), dates.dates, dates.start, dates.end), 300)
    return () => clearTimeout(timer)
    // key resume todo lo que cambia la respuesta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, startPreview])
  const rows = state?.key === key ? state.rows : []
  const nameOf = (id: string) => firstName(athletes.find((a) => a.id === id)?.name ?? '')
  const isOver = rows.some((r) => r.crowded.some((c) => c.total > MAX_PER_DAY))
  const isTooMany = rows.some((r) => list.find((a) => a.athleteId === r.athleteId)?.as === 'addon' && r.addons >= MAX_ADDONS)
  const toggle = (id: string) => setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id].slice(0, MAX_ATHLETES))
  const submit = async () => {
    if (!plan || !dates || !isAnswered) return
    if (await onAssign(plan, list as { athleteId: string; as: EnrollAs }[], dates.anchor, dates.start, goalDate && kind === 'main' ? { name: (plan.goal || t('goal.example')).slice(0, 60), date: goalDate } : null)) { setAnswers({}); setGoalDate(''); if (!athleteId) setChosen([]) }
  }

  if (!plan || !dates) return <div className="flex flex-col items-start gap-3"><p className="text-mute">{t('noPrograms')}</p><ButtonLink small href="/rutinas/programas">{t('goPrograms')}</ButtonLink></div>
  // Solo hace falta elegir cómo contar si no empieza en lunes (o no termina en domingo).
  const isOdd = weekdayOf(when.day) !== (when.mode === 'start' ? 1 : 7)
  return (
    <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <div className="flex flex-col gap-2.5">
        <SelectField label={t('program')} value={programId} onChange={(e) => setProgramId(e.target.value)}>{programs.map((p) => <option key={p.id} value={p.id}>{t('option', { title: p.title, weeks: p.phases.length })}</option>)}</SelectField>
        <PhaseBar phases={plan.phases} />
      </div>
      {!athleteId && (
        <div role="group" aria-label={t('who')} className="flex flex-col gap-2">
          <strong>{t('who')}</strong>
          <div className="flex max-h-52 flex-wrap gap-2 overflow-y-auto p-0.5">{athletes.map((a) => <button key={a.id} type="button" aria-pressed={chosen.includes(a.id)} onClick={() => toggle(a.id)} className={`min-h-11 rounded-full px-4 font-bold ${chosen.includes(a.id) ? 'bg-primary text-on-primary' : 'bg-surface hover:bg-surface-over'}`}>{a.name}</button>)}</div>
        </div>
      )}
      <div className="flex flex-col gap-2"><strong>{t('kind')}</strong>
        <Segmented label={t('kind')} value={kind} onPick={setKind} options={[{ value: 'main', label: t('main') }, { value: 'addon', label: t('addon') }]} />
        <p className="text-[14px] leading-5 text-mute">{t(kind === 'main' ? 'mainText' : 'addonText')}</p>
      </div>
      <div className="flex flex-col gap-2.5"><strong>{t('when')}</strong>
        <Segmented label={t('when')} value={when.mode} onPick={(mode) => setWhen({ mode, count: 'week', day: mode === 'start' ? today : planDates(plan, { mode: 'start', day: today, count: 'week' }, today).end })} options={[{ value: 'start', label: t('starts') }, { value: 'end', label: t('ends') }]} />
        <TextField label={t(when.mode === 'start' ? 'startDay' : 'endDay')} type="date" min={today} max={addDays(today, 365)} value={when.day} onChange={(e) => { if (isDay(e.target.value)) setWhen({ ...when, day: e.target.value }) }} />
        {isOdd && (
          <RadioCards legend={t('count')} name="count" value={when.count} onPick={(count) => setWhen({ ...when, count })} options={(['week', 'day'] as const).map((count) => ({ value: count, label: t(count === 'day' && when.mode === 'end' ? 'dayEndCount' : `${count}Count`), text: t(when.mode === 'start' ? `${count}Start` : `${count}End`, { day: inDay(when.day) }) }))} />
        )}
      </div>
      {kind === 'main' && (
        <div className="flex flex-col gap-2.5">
          <TextField label={t('goal.optional', { goal: plan.goal || t('goal.example') })} hint={t('goal.text')} type="date" min={today} max={addDays(today, 720)} value={goalDate} onChange={(e) => setGoalDate(e.target.value)} />
          {goalDate && dates.end > goalDate && <Note tone="warn" live>{t('late', { goal: plan.goal || t('goal.example'), date: shortDay(goalDate).toLowerCase() })}</Note>}
        </div>
      )}
      {list.filter((a) => mainOf(a.athleteId)).map(({ athleteId: id }) => (
        <div key={id} role="group" aria-label={t('conflict', { name: nameOf(id), title: mainOf(id)!.title })} className="flex flex-col items-start gap-2.5 rounded-field bg-note p-4">
          <p><strong>{t('conflict', { name: nameOf(id), title: mainOf(id)!.title })}</strong> {isOpenPause(mainOf(id)!) ? t('conflictPaused') : t('conflictText', { date: shortDay(mainOf(id)!.end).toLowerCase() })}</p>
          <div className="flex flex-wrap gap-2">{(['replace', 'addon'] as const).map((as) => <button key={as} type="button" aria-pressed={answers[id] === as} onClick={() => setAnswers({ ...answers, [id]: as })} className={`min-h-11 rounded-full border-2 px-4 font-bold ${answers[id] === as ? 'border-primary bg-primary text-on-primary' : 'border-link bg-bg text-link'}`}>{t(as === 'addon' ? 'asAddon' : as)}</button>)}</div>
          {answers[id] === 'replace' && <p className="text-[14px] leading-5">{t('replaceText', { title: mainOf(id)!.title, date: inDay(dates.start) })}</p>}
        </div>
      ))}
      <div role="status" className="flex flex-col gap-2.5">
        {dates.isValid
          ? <Note>{t('result', { from: shortDay(dates.start).toLowerCase(), to: shortDay(dates.end).toLowerCase(), count: dates.dates.length })}{dates.skipped > 0 && <span className="block">{t('skipped', { count: dates.skipped })}</span>}</Note>
          : <Note tone="warn">{t(dates.dates.length || dates.start < today ? 'badDates' : 'nothingLeft')}</Note>}
        {rows.map((r) => {
          const over = r.crowded.find((c) => c.total > MAX_PER_DAY)
          const adding = list.find((a) => a.athleteId === r.athleteId)?.as === 'addon'
          return (
            <div key={r.athleteId} className="contents">
              {adding && r.addons >= MAX_ADDONS && <Note tone="err">{t('tooMany', { name: nameOf(r.athleteId) })}</Note>}
              {over ? <Note tone="err">{t('over', { name: nameOf(r.athleteId), total: over.total, day: inDay(over.date) })}</Note>
                : r.crowded.length > 0 ? <Note tone="warn">{t('crowded', { name: nameOf(r.athleteId), total: r.crowded[0].total, day: inDay(r.crowded[0].date) })}{r.crowded.length > 1 && ` ${t('moreDays', { count: r.crowded.length - 1 })}`}</Note>
                  : r.busyDays > 0 && <Note tone="warn">{t('busy', { name: nameOf(r.athleteId), count: r.busyDays })}</Note>}
            </div>
          )
        })}
      </div>
      <Button type="submit" busy={isSaving} disabled={!dates.isValid || !chosen.length || !isAnswered || isOver || isTooMany}>{!chosen.length ? t('pickWho') : !isAnswered ? t('answer') : athleteId ? t('assign') : t('assignTo', { count: chosen.length })}</Button>
    </form>
  )
}
