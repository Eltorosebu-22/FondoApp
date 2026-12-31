'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useWeekLoad } from '@/packages/hooks/useStore/useCalendarStore'
import type { CalendarChange } from '@/packages/supabase/services/apiDelivery'
import type { CalendarInterface } from '@/packages/types/CalendarInterface'
import type { EnrollmentInterface } from '@/packages/types/EnrollmentInterface'
import { Button } from '@/packages/ui/Button'
import { RadioCards, SelectField, Switch } from '@/packages/ui/Field'
import { Note } from '@/packages/ui/Note'
import { copyWeek, MAX_CHANGES } from '@/packages/utils/calendar'
import { addDays, dayMonth, inDay } from '@/packages/utils/dates'
import { MAX_PER_DAY, WARN_PER_DAY } from '@/packages/utils/enrollment'
import { firstName } from '@/packages/utils/text'

const WEEKS_AHEAD = 16
type Props = { calendar: CalendarInterface; people: { id: string; name: string }[]; programs: EnrollmentInterface[]; isSaving: boolean; onCopy: (changes: CalendarChange[]) => void }

// Una semana a otras personas o a otra fecha. Lo copiado queda suelto y con los ajustes de quien se copió.
export const CopyPanel = ({ calendar: { from, days, today, athletes, assignments }, people, programs, isSaving, onCopy }: Props) => {
  const t = useTranslations('enrollments')
  const range = (monday: string) => t('copy.range', { from: dayMonth(monday), to: dayMonth(addDays(monday, 6)) })
  const sources = Array.from({ length: days / 7 }, (_, i) => addDays(from, i * 7))
  const inWeek = (monday: string) => assignments.filter((a) => a.date >= monday && a.date <= addDays(monday, 6))
  const thisWeek = sources.find((m) => today <= addDays(m, 6)) ?? sources[0]
  const [source, setSource] = useState(sources.find((m) => m >= thisWeek && inWeek(m).length) ?? sources.find((m) => inWeek(m).length) ?? thisWeek)
  const base = addDays(today, -((Math.round((Date.parse(today) - Date.parse(from)) / 86_400_000) % 7 + 7) % 7))
  const targets = Array.from({ length: WEEKS_AHEAD }, (_, i) => addDays(base, i * 7))
  const [target, setTarget] = useState(targets.find((m) => m > source) ?? targets[0])
  const [who, setWho] = useState<string[]>([])
  const [busyDays, setBusyDays] = useState<'skip' | 'add'>('skip')
  const [withProgram, setWithProgram] = useState(false)
  const load = useWeekLoad(target)
  const items = inWeek(source)
  const ofProgram = items.filter((a) => a.enrollmentId)
  const chosen = items.filter((a) => withProgram || !a.enrollmentId)
  const plan = copyWeek({ items: chosen, source, target, who, existing: load ?? [], today, skipBusy: busyDays === 'skip' })
  const nameOf = (id: string) => firstName(people.find((p) => p.id === id)?.name ?? '')
  const isSelf = source === target && who.includes(athletes[0].id)
  const isOver = plan.busiest.total > MAX_PER_DAY

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); onCopy(plan.changes) }}>
      <h2 className="hidden xl:block">{t('copy.title')}</h2>
      <SelectField label={t('copy.source', { name: firstName(athletes[0].name) })} value={source} onChange={(e) => setSource(e.target.value)}>{sources.map((m) => <option key={m} value={m}>{range(m)} · {t('copy.count', { count: inWeek(m).length })}</option>)}</SelectField>
      {ofProgram.length > 0 && <Switch label={t('copy.withProgram', { count: ofProgram.length, title: programs.find((p) => p.id === ofProgram[0].enrollmentId)?.title ?? t('copy.aProgram') })} hint={t(withProgram ? 'copy.programOn' : 'copy.programOff')} checked={withProgram} onToggle={setWithProgram} />}
      <div role="group" aria-label={t('who')} className="flex flex-col gap-2"><strong>{t('who')}</strong>
        <div className="flex max-h-52 flex-wrap gap-2 overflow-y-auto p-0.5">{people.map((p) => <button key={p.id} type="button" aria-pressed={who.includes(p.id)} onClick={() => setWho(who.includes(p.id) ? who.filter((x) => x !== p.id) : [...who, p.id])} className={`min-h-11 rounded-full px-4 font-bold ${who.includes(p.id) ? 'bg-primary text-on-primary' : 'bg-surface hover:bg-surface-over'}`}>{p.id === athletes[0].id ? t('copy.self', { name: firstName(p.name) }) : p.name}</button>)}</div>
      </div>
      <SelectField label={t('copy.target')} value={target} onChange={(e) => setTarget(e.target.value)}>{targets.map((m) => <option key={m} value={m}>{range(m)}</option>)}</SelectField>
      {plan.busy.length > 0 && (
        <RadioCards legend={t('copy.busy', { name: nameOf(plan.busy[0].athleteId), count: plan.busy[0].days, more: plan.busy.length - 1 })} name="busy" value={busyDays} onPick={setBusyDays} options={[{ value: 'skip', label: t('copy.skip'), text: t('copy.skipText') }, { value: 'add', label: t('copy.add'), text: t('copy.addText') }]} />
      )}
      <div role="status" className="flex flex-col gap-2.5">
        {!items.length ? <Note tone="warn">{t('copy.empty')}</Note>
          : !chosen.length ? <Note tone="warn">{t('copy.onlyProgram')}</Note>
            : !who.length ? <Note>{t('copy.pickWho')}</Note>
              : isSelf ? <Note tone="warn">{t('copy.same')}</Note>
                : load && <Note>{t('copy.result', { count: plan.changes.length })}{plan.past > 0 && <span className="block">{t('copy.past', { count: plan.past })}</span>}</Note>}
        {plan.changes.length > MAX_CHANGES && <Note tone="err">{t('copy.tooMany', { count: MAX_CHANGES })}</Note>}
        {plan.busiest.total >= WARN_PER_DAY && <Note tone={isOver ? 'err' : 'warn'}>{t(isOver ? 'over' : 'crowded', { name: nameOf(plan.busiest.athleteId), total: plan.busiest.total, day: inDay(plan.busiest.date) })}</Note>}
      </div>
      <Button type="submit" busy={isSaving} disabled={!load || !plan.changes.length || isSelf || isOver || plan.changes.length > MAX_CHANGES}>{t('copy.save', { count: plan.changes.length })}</Button>
    </form>
  )
}
