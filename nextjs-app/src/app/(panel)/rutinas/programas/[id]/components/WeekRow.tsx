'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { phaseTone, usePhaseName } from '@/packages/components/programs/PhaseBar'
import type { ProgramInterface } from '@/packages/types/ProgramInterface'
import { Icon } from '@/packages/ui/Icon'
import { daysAt, isPhase, MAX_PER_DAY, PHASES } from '@/packages/utils/program'

type Props = {
  week: number; phase: string; program: ProgramInterface; selected: string | null; picked: string | null; canRemove: boolean; canDuplicate: boolean; canDrag: boolean; placeOf: (week: number, weekday: number) => string
  onPhase: (phase: string) => void; onDuplicate: () => void; onRemove: () => void; onDay: (id: string) => void; onEmpty: (weekday: number) => void; onDrop: (data: string, weekday: number) => void
}
const FIELD = 'h-11 w-full min-w-0 rounded-full px-3 text-[14px] font-bold lg:h-9'

// Una semana: renglón de tabla en pantallas anchas, tarjeta con sus 7 días en las demás.
export const WeekRow = ({ week, phase, program, selected, picked, canRemove, canDuplicate, canDrag, placeOf, onPhase, onDuplicate, onRemove, onDay, onEmpty, onDrop }: Props) => {
  const t = useTranslations('programs')
  const nameOf = usePhaseName()
  const [over, setOver] = useState<number | null>(null)
  const [isWriting, setIsWriting] = useState(false)
  return (
    <div role="group" aria-label={t('week', { week })} className="border-t border-surface first:border-t-0 lg:grid lg:min-h-[72px] lg:grid-cols-[168px_repeat(7,minmax(0,1fr))_84px]">
      <div className="flex items-center gap-3 px-4 pt-4 pb-2 lg:flex-col lg:items-stretch lg:justify-center lg:gap-1 lg:py-1.5 lg:pr-2">
        <strong className="shrink-0 lg:text-[14px] lg:leading-[18px]">{t('week', { week })}</strong>
        {isWriting
          ? <input autoFocus aria-label={t('phaseName', { week })} maxLength={30} defaultValue={isPhase(phase) ? '' : phase} onBlur={(e) => { onPhase(e.target.value); setIsWriting(false) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} className={`${FIELD} border border-edge bg-bg`} />
          : <select aria-label={t('phaseOf', { week })} value={phase} onChange={(e) => { if (e.target.value === '+') setIsWriting(true); else onPhase(e.target.value) }} className={`${FIELD} ${phaseTone(phase)}`}>
            <option value="">{nameOf('')}</option>{PHASES.map((p) => <option key={p} value={p}>{nameOf(p)}</option>)}{phase && !isPhase(phase) && <option value={phase}>{phase}</option>}<option value="+">{t('phases.write')}</option>
          </select>}
      </div>
      {[1, 2, 3, 4, 5, 6, 7].map((weekday) => {
        const days = daysAt(program, week, weekday)
        const canAdd = days.length < MAX_PER_DAY && (!days.length || picked === null)
        return (
          <div key={weekday} onDragOver={(e) => { e.preventDefault(); setOver(weekday) }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); setOver(null); onDrop(e.dataTransfer.getData('text/plain'), weekday) }}
            className={`flex min-w-0 items-start gap-3 px-4 py-1 lg:flex-col lg:items-stretch lg:gap-1 lg:border-l lg:border-surface lg:p-[3px] ${over === weekday ? 'bg-surface' : ''}`}>
            <span aria-hidden="true" className="w-9 shrink-0 pt-2.5 text-[14px] font-semibold text-mute lg:hidden">{t(`short.${weekday as 1}`)}</span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {days.map((d) => (
                <button key={d.id} type="button" aria-pressed={selected === d.id} aria-label={`${d.title}, ${placeOf(week, weekday)}`} draggable={canDrag} onDragStart={(e) => e.dataTransfer.setData('text/plain', `dia:${d.id}`)} onClick={() => onDay(d.id)}
                  className={`min-h-11 w-full rounded-xl border-2 px-2 py-1 text-left text-[14px] leading-[17px] font-bold break-words text-ink lg:px-1.5 lg:hyphens-auto ${selected === d.id ? 'border-link bg-bg' : 'border-surface bg-surface hover:border-link'}`}>{d.title}</button>
              ))}
              {canAdd && <button type="button" aria-label={t('addTo', { place: placeOf(week, weekday) })} onClick={() => onEmpty(weekday)} className={`flex w-full flex-1 items-center justify-center rounded-xl text-mute hover:bg-surface hover:text-ink ${days.length ? 'min-h-7' : 'min-h-11 lg:min-h-[60px]'}`}><Icon name="plus" size={16} /></button>}
            </div>
          </div>
        )
      })}
      <div className="flex gap-2 px-3 pt-1 pb-3 lg:flex-col lg:justify-center lg:gap-0 lg:border-l lg:border-surface lg:p-0">
        {canDuplicate && <button type="button" aria-label={t('duplicateOne', { week })} onClick={onDuplicate} className="min-h-11 px-2 text-[14px] font-bold text-link hover:underline lg:min-h-8">{t('duplicate')}</button>}
        {canRemove && <button type="button" aria-label={t('removeOne', { week })} onClick={onRemove} className="min-h-11 px-2 text-[14px] font-bold text-err-ink hover:underline lg:min-h-8">{t('remove')}</button>}
      </div>
    </div>
  )
}
