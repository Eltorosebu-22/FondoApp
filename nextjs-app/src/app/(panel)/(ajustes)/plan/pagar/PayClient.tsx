'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { STRIPE_KEY } from '@/packages/constants/billing'
import { useBillingStore } from '@/packages/hooks/useStore/useBillingStore'
import type { BillingInterface, QuoteInterface } from '@/packages/types/BillingInterface'
import { Button } from '@/packages/ui/Button'
import { CheckField, TextField } from '@/packages/ui/Field'
import { Icon } from '@/packages/ui/Icon'
import { Note } from '@/packages/ui/Note'
import { Segmented } from '@/packages/ui/Segmented'
import { dayOf, longDate } from '@/packages/utils/dates'
import { money } from '@/packages/utils/text'
import { BackLink } from '../components/BackLink'
import { OrderSummary } from '../components/OrderSummary'
import { StripeForm, usePreloadStripe } from '../components/StripeForm'

export const PayClient = ({ initial, initialQuote }: { initial: BillingInterface; initialQuote: QuoteInterface }) => {
  const t = useTranslations('plan')
  const router = useRouter()
  const { billing, quote, secret, isBusy, startQuote, startCheckout, clearSecret } = useBillingStore(initial, initialQuote)
  usePreloadStripe()
  const [code, setCode] = useState('')
  const [ok, setOk] = useState(false)
  const plan = billing.plans.find((p) => p.code === quote?.plan_code)
  if (!quote || !plan) return null
  const total = quote.amount_cents - quote.discount_cents
  const day = longDate(dayOf(quote.first_charge_at, billing.timezone))
  const amount = `${money(quote.amount_cents)} ${t(quote.interval === 'year' ? 'perYear' : 'perMonth')}`
  // Cualquier cambio en el monto obliga a aceptar de nuevo.
  const ask = (interval: QuoteInterface['interval'], withCode: string) => { setOk(false); void startQuote(quote.plan_code, interval, withCode) }
  const done = `/plan/listo?pago=1${billing.subscription ? `&antes=${billing.subscription.id}` : ''}`
  const steps = [t('pay.steps.review'), t('pay.steps.card')]
  const step = secret ? 1 : 0
  return (
    <>
      <BackLink />
      <h2 className="title">{quote.trial_days ? t('pay.trialTitle', { days: quote.trial_days }) : t('pay.title')}</h2>
      <div className="grid items-start gap-[18px] xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="xl:order-last"><OrderSummary plan={plan} quote={quote} firstCharge={day} /></div>
        <section className="flex min-w-0 flex-col gap-6 rounded-card border border-surface bg-bg p-5 sm:p-7">
          <ol className="flex flex-wrap gap-x-6 gap-y-2">
            {steps.map((name, i) => (
              <li key={name} aria-current={i === step ? 'step' : undefined} className={`flex items-center gap-2.5 font-bold ${i > step ? 'text-mute' : ''}`}>
                <span className={`flex size-8 items-center justify-center rounded-full ${i < step ? 'bg-ok text-ok-ink' : i === step ? 'bg-primary text-on-primary' : 'bg-off text-off-ink'}`}>{i < step ? <><Icon name="check" size={16} /><span className="sr-only">{t('pay.stepDone')}</span></> : i + 1}</span>{name}
              </li>
            ))}
          </ol>
          {secret ? (
            <>
              <StripeForm secret={secret} returnTo={done} expectedCents={quote.trial_days ? 0 : total} label={(due) => (quote.trial_days ? t('pay.startTrial') : t('pay.payNow', { amount: due }))} onDone={() => router.push(done)} />
              <Button tone="quiet" onClick={clearSecret}>{t('pay.review')}</Button>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1.5"><span className="text-[14px] leading-5 font-semibold">{t('period')}</span><div><Segmented label={t('period')} value={quote.interval} disabled={isBusy('quote')} onPick={(interval) => ask(interval, quote.referral_code ?? '')} options={[{ value: 'month', label: t('month') }, { value: 'year', label: t('year') }]} /></div></div>
              {billing.canTry && !quote.trial_days && <Note tone="warn">{t('pay.noTrial')}</Note>}
              <form onSubmit={(e) => { e.preventDefault(); ask(quote.interval, code) }} className="flex flex-col gap-2">
                <div className="flex items-end gap-2"><div className="min-w-0 flex-1"><TextField label={t('pay.code')} maxLength={40} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /></div><Button type="submit" tone="outline" disabled={!code.trim()} busy={isBusy('quote')}>{t('pay.apply')}</Button></div>
                {quote.referral_code && <Note tone="ok" live>{t('pay.codeOn', { code: quote.referral_code })}</Note>}
              </form>
              <CheckField checked={ok} onCheck={setOk} label={quote.trial_days ? t('pay.acceptTrial', { date: day, first: money(total), amount }) : t('pay.accept', { first: money(total), amount })} />
              <div className="flex flex-col gap-2">
                {STRIPE_KEY ? <Button disabled={!ok} busy={isBusy('checkout')} onClick={startCheckout}>{t('pay.continue')}</Button> : <Note tone="warn">{t('pay.unavailable')}</Note>}
                {STRIPE_KEY && !ok && <p className="text-center text-[14px] leading-5 text-mute">{t('pay.needOk')}</p>}
              </div>
              <Link href="/terminos" target="_blank" className="self-center font-semibold text-link underline underline-offset-4">{t('terms')}</Link>
            </>
          )}
        </section>
      </div>
    </>
  )
}
