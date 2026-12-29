import { useTranslations } from 'next-intl'
import type { PlanInterface, QuoteInterface } from '@/packages/types/BillingInterface'
import { PlanPyramid } from '@/packages/ui/PlanPyramid'
import { money } from '@/packages/utils/text'

export const OrderSummary = ({ plan, quote, firstCharge }: { plan: PlanInterface; quote: QuoteInterface; firstCharge: string }) => {
  const t = useTranslations('plan')
  const total = quote.amount_cents - quote.discount_cents
  const row = (label: string, value: string) => <div className="flex justify-between gap-4 border-t border-ink/15 py-3"><dt>{label}</dt><dd className="text-right font-bold tabular-nums">{value}</dd></div>
  return (
    <aside aria-label={t('pay.summary')} className="flex flex-col gap-5 rounded-card bg-surface p-6">
      <div className="flex items-center gap-4">
        <PlanPyramid level={plan.position} />
        <div><h3 className="text-[20px] leading-[26px] font-bold">{plan.name}</h3><p className="text-[14px] leading-5 text-mute">{t('athletes', { count: plan.maxAthletes })}</p></div>
      </div>
      <p aria-live="polite"><span className="block font-semibold">{t('pay.today')}</span><span className="wide block text-[34px] leading-10 tabular-nums">{money(quote.trial_days ? 0 : total)}</span></p>
      <dl className="-mb-3">
        {quote.discount_cents > 0 && row(t('pay.discount'), `−${money(quote.discount_cents)}`)}
        {quote.trial_days > 0 && row(t('pay.firstOn', { date: firstCharge }), money(total))}
        {row(t('pay.after'), `${money(quote.amount_cents)} ${t(quote.interval === 'year' ? 'perYear' : 'perMonth')}`)}
      </dl>
    </aside>
  )
}
