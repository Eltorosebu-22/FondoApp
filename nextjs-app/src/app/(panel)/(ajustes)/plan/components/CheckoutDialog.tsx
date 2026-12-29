'use client'

import { EmbeddedCheckout, EmbeddedCheckoutProvider } from '@stripe/react-stripe-js'
import { loadStripe, type Stripe } from '@stripe/stripe-js'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { STRIPE_KEY } from '@/packages/constants/billing'
import type { useBillingStore } from '@/packages/hooks/useStore/useBillingStore'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { CheckField, TextField } from '@/packages/ui/Field'
import { money } from '@/packages/utils/text'

// Stripe.js se descarga solo cuando alguien va a pagar.
let stripe: Promise<Stripe | null> | null = null
const getStripe = () => (stripe ??= loadStripe(STRIPE_KEY))

export const CheckoutDialog = ({ store, date }: { store: ReturnType<typeof useBillingStore>; date: (at: string | null) => string }) => {
  const t = useTranslations('plan')
  const { billing, quote, secret, isBusy, startQuote, startCheckout, finishPayment, clearQuote, clearSecret } = store
  const [code, setCode] = useState('')
  const [ok, setOk] = useState(false)
  const close = () => { clearSecret(); clearQuote(); setOk(false); setCode('') }
  if (secret) return (
    <Dialog open onClose={close} title={t(secret.kind === 'card' ? 'card' : 'pay.title')} note={t('pay.stripe')}>
      <EmbeddedCheckoutProvider key={secret.value} stripe={getStripe()} options={{ clientSecret: secret.value, onComplete: () => { setOk(false); setCode(''); void finishPayment() } }}><EmbeddedCheckout /></EmbeddedCheckoutProvider>
    </Dialog>
  )
  if (!quote) return null
  const total = quote.amount_cents - quote.discount_cents
  const per = t(quote.interval === 'year' ? 'perYear' : 'perMonth')
  const day = date(quote.first_charge_at)
  const row = (label: string, value: string) => <div className="flex justify-between gap-4 border-t border-surface py-3"><dt className="text-mute">{label}</dt><dd className="text-right font-bold">{value}</dd></div>
  return (
    <Dialog open onClose={close} title={quote.trial_days ? t('pay.trialTitle', { days: quote.trial_days }) : t('pay.title')}>
      <dl>
        {row(t('pay.plan'), billing.plans.find((p) => p.code === quote.plan_code)?.name ?? '')}
        {row(t('pay.today'), money(quote.trial_days ? 0 : total))}
        {quote.trial_days > 0 && row(t('pay.first'), `${money(total)}, ${day}`)}
        {quote.discount_cents > 0 && row(t('pay.discount'), `−${money(quote.discount_cents)}`)}
        {row(t('pay.after'), `${money(quote.amount_cents)} ${per}`)}
      </dl>
      <form onSubmit={(e) => { e.preventDefault(); setOk(false); void startQuote(quote.plan_code, quote.interval, code) }} className="flex items-end gap-2"><div className="flex-1"><TextField label={t('pay.code')} hint={quote.referral_code ? t('pay.codeOn', { code: quote.referral_code }) : undefined} maxLength={40} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /></div><Button type="submit" tone="quiet" disabled={!code.trim()} busy={isBusy('quote')}>{t('pay.apply')}</Button></form>
      <CheckField label={quote.trial_days ? t('pay.acceptTrial', { date: day, first: money(total), amount: `${money(quote.amount_cents)} ${per}` }) : t('pay.accept', { first: money(total), amount: `${money(quote.amount_cents)} ${per}` })} checked={ok} onCheck={setOk} />
      <p className="text-[14px] text-mute"><Link href="/terminos" target="_blank" className="font-semibold text-primary underline underline-offset-4">{t('terms')}</Link></p>
      {STRIPE_KEY ? <Button disabled={!ok} busy={isBusy('checkout')} onClick={startCheckout}>{t('pay.continue')}</Button> : <p className="rounded-field bg-warn px-4 py-3 text-warn-ink">{t('pay.unavailable')}</p>}
    </Dialog>
  )
}
