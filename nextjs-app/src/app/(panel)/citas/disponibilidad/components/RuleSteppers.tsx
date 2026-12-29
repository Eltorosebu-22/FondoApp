import { useTranslations } from 'next-intl'
import type { BookingRulesInterface } from '@/packages/types/AppointmentInterface'
import { Stepper } from '@/packages/ui/Stepper'

const CHOICES = { noticeHours: [0, 2, 12, 24, 48], bufferMin: [0, 5, 10, 15, 30], maxPerDay: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12], windowWeeks: [2, 4, 8, 12] }
type Key = keyof typeof CHOICES
// Cada regla avanza por sus opciones; se guardan con el botón del encabezado.
export const RuleSteppers = ({ settings, disabled, onChange }: { settings: BookingRulesInterface; disabled: boolean; onChange: (part: Partial<BookingRulesInterface>) => void }) => {
  const t = useTranslations('booking.rules')
  const step = (key: Key, label: string, text: (n: number) => string) => {
    const now = settings[key] ?? 0
    const options = [...new Set([...CHOICES[key], now])].sort((a, b) => a - b)
    return <Stepper inline label={label} value={options.indexOf(now)} max={options.length - 1} text={text(now)} onStep={(i) => onChange({ [key]: key === 'maxPerDay' ? options[i] || null : options[i] })} />
  }
  return (
    <fieldset disabled={disabled}>
      {step('noticeHours', t('notice'), (n) => (n ? t('hours', { n }) : t('noNotice')))}
      {step('bufferMin', t('buffer'), (n) => (n ? `${n} min` : t('noBuffer')))}
      {step('maxPerDay', t('max'), (n) => (n ? String(n) : t('noMax')))}
      {step('windowWeeks', t('window'), (n) => t('weeks', { n }))}
    </fieldset>
  )
}
