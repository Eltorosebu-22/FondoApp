import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaChangeCard, supaChangePlan, supaCheckout, supaEndPlan, supaQuote, supaReadLastSubscription, supaPayments } from '@/packages/supabase/services/apiBilling'
import { billingSlice } from '@/packages/store/slices/billing.slice'
import type { BillingInterface, Interval, QuoteInterface, PaymentsInterface } from '@/packages/types/BillingInterface'
import { unwrap, type AppError } from '@/packages/utils/result'
import { useSection } from './useSection'
import { useSessionStore } from './useSessionStore'

const KNOWN = ['too_many_attempts', 'invalid_code', 'price_changed', 'already_subscribed', 'disputed', 'no_subscription', 'payment_due', 'same_plan', 'card_declined'] as const
type Known = (typeof KNOWN)[number]
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

export const useBillingStore = (initial: BillingInterface, initialQuote: QuoteInterface | null = null) => {
  const router = useRouter()
  const t = useTranslations('plan')
  const { session } = useSessionStore()
  const { data: billing, save, isBusy } = useSection(billingSlice, (s) => s.billing.data, initial)
  const [quote, setQuote] = useState(initialQuote)
  const [secret, setSecret] = useState<string | null>(null)
  const [payments, setPayments] = useState<PaymentsInterface | 'failed' | null>(null)

  // Los rechazos de cobro llegan como clave: aquí se vuelven texto claro.
  const act = (key: string, action: () => Promise<void>, done?: string) => save(key, async () => {
    try { await action() } catch (raw) {
      const { code } = raw as AppError
      throw KNOWN.includes(code as Known) ? { code: 'P0002', message: t(`errors.${code as Known}`) } : raw
    }
  }, done)

  // Si falla, solo esa parte de la pantalla lo dice: el plan se sigue viendo.
  const startPayments = useCallback(async () => {
    const { data } = await supaPayments(browserDb())
    setPayments((before) => data ?? (before && before !== 'failed' ? before : 'failed'))
  }, [])
  const startQuote = (plan: string, interval: Interval, code: string) => act('quote', async () => { setQuote(unwrap(await supaQuote(browserDb(), plan, interval, code))) })
  const startCheckout = () => act('checkout', async () => { if (quote) setSecret(unwrap(await supaCheckout(browserDb(), quote)).client_secret) })
  const startCard = () => act('card', async () => { setSecret(unwrap(await supaChangeCard(browserDb())).client_secret) })
  const startChange = (plan: string, interval: Interval) => act('change', async () => { unwrap(await supaChangePlan(browserDb(), plan, interval)); void startPayments() }, t('changed'))
  const startEnd = (end: boolean) => act('end', async () => { unwrap(await supaEndPlan(browserDb(), end)) }, t(end ? 'ended' : 'resumed'))
  // Stripe avisa aparte: se espera hasta un minuto a que la base tenga la suscripción nueva.
  const tenantId = session?.tenantId
  const startWaiting = useCallback(async (before: string | null, signal: AbortSignal): Promise<boolean> => {
    if (!tenantId) return new Promise(() => {}) // La sesión llega un instante después y vuelve a llamar.
    for (let i = 0; i < 24 && !signal.aborted; i++) {
      const { data } = await supaReadLastSubscription(browserDb(), tenantId)
      if (data && data.stripe_subscription_id !== before) {
        router.refresh()
        return true
      }
      await pause(2500)
    }
    return false
  }, [tenantId, router])
  // El menú conserva el plan de antes de pagar: se vuelve a pedir.
  const startMenuSync = useCallback(() => router.refresh(), [router])
  return { billing, quote, secret, payments, isBusy, startQuote, startCheckout, startCard, startChange, startEnd, startPayments, startWaiting, startMenuSync, clearSecret: () => setSecret(null) }
}
