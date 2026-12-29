'use client'

import { useTranslations } from 'next-intl'
import type { CalendarChange } from '@/packages/supabase/services/apiDelivery'
import type { CalendarInterface } from '@/packages/types/CalendarInterface'
import { Button } from '@/packages/ui/Button'
import { SelectField, TextField } from '@/packages/ui/Field'
import { Stepper } from '@/packages/ui/Stepper'
import { add, repeatDays } from '@/packages/utils/calendar'
import { addDays, dayMonth, isDay } from '@/packages/utils/dates'

export interface PlanForm { workoutId: string; from: string; weekdays: number[]; weeks: number }
type Props = { form: PlanForm; days: string[]; calendar: CalendarInterface; isSaving: boolean; onForm: (form: PlanForm | null) => void; onApply: (changes: CalendarChange[]) => void }

export const AddWorkouts = ({ form, days, calendar, isSaving, onForm, onApply }: Props) => {
  const t = useTranslations('calendar')
  const skipped = repeatDays(form.from, form.weekdays, form.weeks).length - days.length
  const toggle = (day: number) => onForm({ ...form, weekdays: form.weekdays.includes(day) ? form.weekdays.filter((d) => d !== day) : [...form.weekdays, day] })
  return (
    <section className="rounded-card border-2 border-link bg-bg p-5"><h2 className="pb-3">{t('addTitle')}</h2>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); onApply(days.map((day) => add(calendar.athletes[0].id, form.workoutId, day))) }}>
        <SelectField label={t('workout')} value={form.workoutId} onChange={(e) => onForm({ ...form, workoutId: e.target.value })}>{calendar.workouts.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}</SelectField>
        <TextField label={t('from')} type="date" min={calendar.today} max={addDays(calendar.today, 300)} value={form.from} onChange={(e) => { if (isDay(e.target.value) && e.target.value >= calendar.today) onForm({ ...form, from: e.target.value }) }} />
        <div role="group" aria-label={t('weekdays')}>
          <p className="pb-1.5 text-[14px] leading-5 font-semibold">{t('weekdays')}</p>
          <div className="flex justify-between gap-1">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => <button key={d} type="button" aria-label={t(`names.${d as 1}`)} aria-pressed={form.weekdays.includes(d)} onClick={() => toggle(d)} className={`size-11 min-w-0 rounded-full font-bold ${form.weekdays.includes(d) ? 'bg-primary text-on-primary' : 'bg-surface'}`}>{t(`letters.${d as 1}`)}</button>)}
          </div>
        </div>
        <Stepper label={t('during')} value={form.weeks} min={1} max={12} text={t('weeks', { count: form.weeks })} onStep={(weeks) => onForm({ ...form, weeks })} />
        <p className="rounded-[18px] bg-note px-4 py-3">{days.length ? t('range', { from: dayMonth(days[0]), to: dayMonth(days.at(-1)!) }) : t('pickDay')}{skipped > 0 && <span className="block">{t('skipped', { count: skipped })}</span>}</p>
        <div className="flex gap-2.5"><Button tone="outline" onClick={() => onForm(null)}>{t('close')}</Button><Button type="submit" className="flex-1" busy={isSaving} disabled={!days.length || !form.workoutId}>{t('addCount', { count: days.length })}</Button></div>
      </form>
    </section>
  )
}
