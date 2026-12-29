import { useTranslations } from 'next-intl'
import type { LocationInterface, RuleInterface } from '@/packages/types/AppointmentInterface'
import { IconButton } from '@/packages/ui/Button'
import { Card } from '@/packages/ui/Layout'
import { clock, HALF_HOURS, wrongRule } from '@/packages/utils/hours'

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const
const BOX = 'h-12 rounded-field border border-edge bg-bg px-3 text-[16px]'
type Props = { rules: RuleInterface[]; locations: LocationInterface[]; canEdit: boolean; onChange: (index: number, part: Partial<RuleInterface>) => void; onRemove: (index: number) => void; onAdd: (weekday: number, start: number) => void; onCopy: (rules: RuleInterface[]) => void }

// Los mismos horarios en lista, para pantallas chicas.
export const HoursList = ({ rules, locations, canEdit, onChange, onRemove, onAdd, onCopy }: Props) => {
  const t = useTranslations('booking')
  return (
    <Card title={t('hours.title')} className="lg:hidden">
      <ul>
        {DAYS.map((weekday) => {
          const mine = rules.map((r, index) => ({ r, index })).filter(({ r }) => r.weekday === weekday)
          const last = Math.max(0, ...mine.map(({ r }) => r.end))
          return (
            <li key={weekday} className="border-t border-surface py-3">
              <div className="flex min-h-11 items-center justify-between gap-2"><strong>{t(`weekdays.${weekday}`)}</strong>
                {canEdit && <span className="flex">{weekday < 6 && mine.length > 0 && <IconButton icon="copy" label={t('hours.copy')} onClick={() => onCopy(mine.map(({ r }) => r))} />}<IconButton icon="plus" label={t('hours.add', { day: t(`weekdays.${weekday}`) })} disabled={last > 1380} onClick={() => onAdd(weekday, last ? Math.min(last + 60, 1380) : 540)} /></span>}
              </div>
              {!mine.length && <p className="text-mute">{t('hours.closed')}</p>}
              {mine.map(({ r, index }) => {
                const wrong = wrongRule(rules, r)
                return (
                  <div key={index} className="pb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <select aria-label={t('hours.from')} disabled={!canEdit} value={r.start} onChange={(e) => onChange(index, { start: Number(e.target.value) })} className={BOX}>{HALF_HOURS.slice(0, -1).map((m) => <option key={m} value={m}>{clock(m)}</option>)}</select>
                      <span>{t('hours.to')}</span>
                      <select aria-label={t('hours.until')} disabled={!canEdit} value={r.end} onChange={(e) => onChange(index, { end: Number(e.target.value) })} className={BOX}>{HALF_HOURS.slice(1).map((m) => <option key={m} value={m}>{clock(m)}</option>)}</select>
                      <select aria-label={t('hours.where')} disabled={!canEdit} value={r.locationId ?? ''} onChange={(e) => onChange(index, { locationId: e.target.value || null })} className={`${BOX} order-last w-full`}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}<option value="">{t('video')}</option></select>
                      {canEdit && <IconButton icon="trash" label={t('hours.remove')} onClick={() => onRemove(index)} />}
                    </div>
                    {wrong && <p className="pt-1 text-[14px] text-err-ink"><strong>Error:</strong> {t(`hours.${wrong}`)}</p>}
                  </div>
                )
              })}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
