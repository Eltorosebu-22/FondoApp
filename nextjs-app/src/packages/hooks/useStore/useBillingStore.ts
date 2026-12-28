import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaChangeCard, supaChangePlan, supaCheckout, supaEndPlan, supaQuote, supaReadPlanCode, supaReceipts } from '@/packages/supabase/services/apiBilling'
import { billingSlice } from '@/packages/store/slices/billing.slice'
import type { BillingInterface, Interval, QuoteInterface, ReceiptInterface } from '@/packages/types/BillingInterface'
import { unwrap, type AppError } from '@/packages/utils/result'
import { useSection } from './useSection'
import { useSessionStore } from './useSessionStore'

const KNOWN = ['too_many_attempts', 'invalid_code', 'price_changed', 'already_subscribed', 'disputed', 'no_subscription', 'payment_due', 'same_plan', 'card_declined'] as const
type Known = (typeof KNOWN)[number]
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

export const useBillingStore = (initial: BillingInterface) => {
  const router = useRouter()
  const t = useTranslations('plan')
  const { session } = useSessionStore()
  const { data: billing, save, isBusy } = useSection(billingSlice, (s) => s.billing.data, initial)
  const [quote, setQuote] = useState<QuoteInterface | null>(null)
  const [secret, setSecret] = useState<{ value: string; kind: 'checkout' | 'card' } | null>(null)
  const [receipts, setReceipts] = useState<ReceiptInterface[] | null>(null)
  const [isActivating, setIsActivating] = useState(false)

  // Los rechazos de cobro llegan como clave: aquí se vuelven texto claro.
  const act = (key: string, action: () => Promise<void>, done?: string) => save(key, async () => {
    try { await action() } catch (raw) {
      const { code } = raw as AppError
      throw KNOWN.includes(code as Known) ? { code: 'P0002', message: t(`errors.${code as Known}`) } : raw
    }
  }, done)

  const startQuote = (plan: string, interval: Interval, code: string) => act('quote', async () => { setQuote(unwrap(await supaQuote(browserDb(), plan, interval, code))) })
  const startCheckout = () => act('checkout', async () => { if (quote) setSecret({ value: unwrap(await supaCheckout(browserDb(), quote)).client_secret, kind: 'checkout' }) })
  const startCard = () => act('card', async () => { setSecret({ value: unwrap(await supaChangeCard(browserDb())).client_secret, kind: 'card' }) })
  const startChange = (plan: string, interval: Interval) => act('change', async () => { unwrap(await supaChangePlan(browserDb(), plan, interval)) }, t('changed'))
  const startEnd = (end: boolean) => act('end', async () => { unwrap(await supaEndPlan(browserDb(), end)) }, t(end ? 'ended' : 'resumed'))
  const startReceipts = () => act('receipts', async () => { setReceipts(unwrap(await supaReceipts(browserDb())).receipts) })
  // Stripe avisa aparte. Se espera hasta un minuto a que la base tenga el plan.
  const finishPayment = async () => {
    const kind = secret?.kind
    setSecret(null)
    setQuote(null)
    if (kind === 'checkout' && session) {
      setIsActivating(true)
      for (let i = 0; i < 20; i++) {
        const { data } = await supaReadPlanCode(browserDb(), session.tenantId)
        if (data && data.plan_code !== 'none') break
        await pause(3000)
      }
      setIsActivating(false)
    }
    router.refresh()
  }
  return { billing, quote, secret, receipts, isActivating, isBusy, startQuote, startCheckout, startCard, startChange, startEnd, startReceipts, finishPayment, clearQuote: () => setQuote(null), clearSecret: () => setSecret(null) }
}
