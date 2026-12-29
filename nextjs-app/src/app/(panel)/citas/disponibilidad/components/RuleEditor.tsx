import { useTranslations } from 'next-intl'
import type { BookingRulesInterface, LocationInterface, RuleInterface } from '@/packages/types/AppointmentInterface'
import { Button } from '@/packages/ui/Button'
import { SelectField } from '@/packages/ui/Field'
import { clock, HALF_HOURS } from '@/packages/utils/hours'

type Props = { rule: RuleInterface; error: 'badOrder' | 'clash' | null; locations: LocationInterface[]; settings: BookingRulesInterface; onChange: (part: Partial<RuleInterface>) => void; onCopy: () => void; onRemove: () => void; onDone: () => void }
export const RuleEditor = ({ rule, error, locations, settings, onChange, onCopy, onRemove, onDone }: Props) => {
  const t = useTranslations('booking')
  const fits = Math.floor((rule.end - rule.start + settings.bufferMin) / (60 + settings.bufferMin))
  return (
    <section aria-label={t('hours.edit')} className="flex flex-col gap-4 rounded-card border-2 border-link bg-bg p-5">
      <h2>{t('hours.edit')}</h2>
      <SelectField label={t('hours.day')} value={rule.weekday} onChange={(e) => onChange({ weekday: Number(e.target.value) })}>{([1, 2, 3, 4, 5, 6, 7] as const).map((d) => <option key={d} value={d}>{t(`weekdays.${d}`)}</option>)}</SelectField>
      <div className="grid grid-cols-2 gap-3">
        <SelectField label={t('hours.from')} value={rule.start} onChange={(e) => onChange({ start: Number(e.target.value) })}>{HALF_HOURS.slice(0, -1).map((m) => <option key={m} value={m}>{clock(m)}</option>)}</SelectField>
        <SelectField label={t('hours.until')} value={rule.end} onChange={(e) => onChange({ end: Number(e.target.value) })}>{HALF_HOURS.slice(1).map((m) => <option key={m} value={m}>{clock(m)}</option>)}</SelectField>
      </div>
      <SelectField label={t('hours.where')} value={rule.locationId ?? ''} onChange={(e) => onChange({ locationId: e.target.value || null })}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}<option value="">{t('video')}</option></SelectField>
      <p role="status" className={error ? 'text-err-ink' : 'text-mute'}>{error ? t(`hours.${error}`) : t('hours.fits', { count: fits })}</p>
      <Button small tone="quiet" disabled={error !== null} onClick={onCopy}>{t('hours.copy')}</Button>
      <div className="flex gap-2.5"><Button tone="danger" onClick={onRemove}>{t('hours.removeShort')}</Button><Button tone="outline" className="flex-1" onClick={onDone}>{t('hours.done')}</Button></div>
    </section>
  )
}
