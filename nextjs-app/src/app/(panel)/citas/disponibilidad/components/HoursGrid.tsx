import { useTranslations } from 'next-intl'
import type { LocationInterface, RuleInterface } from '@/packages/types/AppointmentInterface'
import { clock, shortClock } from '@/packages/utils/hours'

const HOUR = 50
const DAYS = [1, 2, 3, 4, 5, 6, 7] as const
type Props = { rules: RuleInterface[]; locations: LocationInterface[]; picked: number | null; canEdit: boolean; onPick: (index: number) => void; onAdd: (weekday: number, start: number) => void }

// La semana tipo: cada bloque es un horario en el que se puede reservar.
export const HoursGrid = ({ rules, locations, picked, canEdit, onPick, onAdd }: Props) => {
  const t = useTranslations('booking')
  const first = Math.min(7, ...rules.map((r) => Math.floor(r.start / 60)))
  const last = Math.max(20, ...rules.map((r) => Math.ceil(r.end / 60)))
  const hours = Array.from({ length: last - first }, (_, i) => first + i)
  const place = (id: string | null) => (id === null ? t('videoShort') : locations.find((l) => l.id === id)?.name ?? '')
  return (
    <div className="overflow-hidden rounded-card border border-surface bg-bg max-lg:hidden">
      <div className="grid grid-cols-[60px_repeat(7,minmax(0,1fr))]">
        <span className="bg-soft" />
        {DAYS.map((d) => <strong key={d} className="bg-soft py-3 text-center">{t(`weekdays.${d}`).slice(0, 3)}</strong>)}
        <div aria-hidden="true">{hours.map((h) => <span key={h} style={{ height: HOUR }} className="block border-t border-surface pt-0.5 pr-2 text-right text-[14px] leading-5 text-mute">{h}:00</span>)}</div>
        {DAYS.map((d) => (
          <div key={d} className="relative border-l border-surface">
            {hours.map((h) => (canEdit
              ? <button key={h} type="button" aria-label={t('hours.addAt', { day: t(`weekdays.${d}`), time: clock(h * 60) })} onClick={() => onAdd(d, h * 60)} style={{ height: HOUR }} className="block w-full border-t border-surface hover:bg-surface/60 focus-visible:relative focus-visible:-outline-offset-3" />
              : <span key={h} style={{ height: HOUR }} className="block border-t border-surface" />))}
            {rules.map((r, i) => r.weekday === d && (
              <button key={i} type="button" disabled={!canEdit} aria-pressed={i === picked} onClick={() => onPick(i)} style={{ top: ((r.start - first * 60) / 60) * HOUR + 2, height: Math.max(22, ((r.end - r.start) / 60) * HOUR - 3) }} className={`absolute inset-x-0.5 flex flex-col items-start overflow-hidden rounded-xl border-2 px-1.5 text-left text-[14px] leading-5 text-night ${r.locationId === null ? 'bg-video' : 'bg-free'} ${i === picked ? 'border-link' : 'border-transparent'}`}>
                <strong className="block max-w-full truncate">{t('hours.span', { from: shortClock(r.start), to: shortClock(r.end) })}</strong>
                {r.end - r.start >= 60 && <span className={`max-w-full hyphens-auto ${r.end - r.start >= 120 ? 'line-clamp-3 break-words' : 'block truncate'}`}>{place(r.locationId)}</span>}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
