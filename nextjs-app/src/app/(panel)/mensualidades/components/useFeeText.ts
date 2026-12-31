import { useTranslations } from 'next-intl'
import type { FeeInterface } from '@/packages/types/FeesInterface'
import type { BadgeTone } from '@/packages/ui/Layout'
import { shortDay } from '@/packages/utils/dates'
import { feeState, type FeeStatus } from '@/packages/utils/fees'
import { money } from '@/packages/utils/text'

export const TONES: Record<FeeStatus, BadgeTone> = { due: 'err', soon: 'warn', ok: 'ok', settled: 'ok', class: 'plain', none: 'plain' }

// Cómo se dice cada mensualidad: igual en la lista y en el panel.
export const useFeeText = (today: string) => {
  const t = useTranslations('fees')
  const amount = (fee: FeeInterface | null) => (fee ? `${money(fee.amount)} ${t(`every.${fee.unit}`, { count: fee.count })}` : t('noAmount'))
  const when = (fee: FeeInterface | null) => {
    if (!fee) return t('noDate')
    if (!fee.dueOn) return t(fee.unit === 'class' ? 'noDue' : 'settledText')
    return t(fee.dueOn < today ? 'since' : fee.dueOn === today ? 'dueToday' : 'dueOn', { date: shortDay(fee.dueOn).toLowerCase() })
  }
  // «Debe 2 meses» solo si paga por mes; en lo demás se cuentan pagos.
  const owes = (fee: FeeInterface) => {
    const { owed, times } = feeState(fee, today)
    return t(fee.unit === 'month' && fee.count === 1 ? 'owesMonths' : 'owesTimes', { count: times, amount: money(owed) })
  }
  return { amount, when, owes }
}
