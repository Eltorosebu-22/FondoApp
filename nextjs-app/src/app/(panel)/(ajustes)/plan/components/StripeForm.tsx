'use client'

import { CheckoutElementsProvider, PaymentElement, useCheckoutElements } from '@stripe/react-stripe-js/checkout'
import { loadStripe, type Stripe } from '@stripe/stripe-js'
import { useTranslations } from 'next-intl'
import { useEffect, useMemo, useState } from 'react'
import { STRIPE_KEY } from '@/packages/constants/billing'
import { useTheme } from '@/packages/hooks/useTheme'
import { Button } from '@/packages/ui/Button'
import { Skeleton } from '@/packages/ui/Layout'
import { NavIcon } from '@/packages/ui/NavIcon'
import { Note } from '@/packages/ui/Note'
import { money } from '@/packages/utils/text'
import { STRIPE_FONTS, stripeLook } from '@/packages/utils/stripeLook'

type Props = { secret: string; returnTo: string; expectedCents?: number; label: (amount: string) => string; onDone: () => void }

// Stripe.js se descarga solo en las pantallas de pago. Si falla, el siguiente intento empieza de cero.
let stripe: Promise<Stripe | null> | null = null
const getStripe = () => (stripe ??= loadStripe(STRIPE_KEY, { locale: 'es-419' }))

// La pantalla lo pide desde que abre: así la tarjeta ya está lista al llegar a ese paso.
export const usePreloadStripe = () => useEffect(() => { if (STRIPE_KEY) getStripe().catch(() => { stripe = null }) }, [])

const SLOW_MS = 8000
const Fields = ({ returnTo, expectedCents, label, onDone }: Omit<Props, 'secret'>) => {
  const t = useTranslations('plan.pay')
  const state = useCheckoutElements()
  const [isReady, setIsReady] = useState(false)
  const [isPaying, setIsPaying] = useState(false)
  const [error, setError] = useState('')
  const [isBroken, setIsBroken] = useState(false)
  const [isSlow, setIsSlow] = useState(false)
  useEffect(() => {
    if (isReady) return
    const timer = setTimeout(() => setIsSlow(true), SLOW_MS)
    return () => clearTimeout(timer)
  }, [isReady])
  const slow = isSlow && !isReady && <Note tone="info" live>{t('slow')}</Note>
  if (state.type === 'loading') return <div className="flex flex-col gap-5"><Skeleton className="h-64" />{slow}</div>
  if (state.type === 'error' || isBroken) return <Note tone="err">{t('broken')}</Note>
  const { checkout } = state
  // Lo que Stripe va a cobrar de verdad. Si no es lo que la persona aceptó, no se cobra.
  const cents = Math.round((checkout.total.total.minorUnitsAmount * 100) / checkout.minorUnitsAmountDivisor)
  if (expectedCents !== undefined && (cents !== expectedCents || checkout.currency !== 'mxn')) return <Note tone="err">{t('mismatch')}</Note>
  // El motivo del rechazo se queda hasta el siguiente intento: Stripe avisa un cambio justo después de rechazar.
  const pay = async () => {
    setError('')
    setIsPaying(true)
    try {
      const result = await checkout.confirm({ redirect: 'if_required', returnUrl: new URL(returnTo, location.origin).href })
      if (result.type === 'success') return onDone()
      setError(result.error.message)
    } catch {
      setError(t('broken'))
    }
    setIsPaying(false)
  }
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); void pay() }} className="flex flex-col gap-5">
      <div className="relative min-h-64">
        {!isReady && <Skeleton className="absolute inset-0" />}
        <PaymentElement onReady={() => setIsReady(true)} onLoadError={() => setIsBroken(true)} options={{ layout: 'tabs', wallets: { link: 'never' } }} />
      </div>
      {slow}
      {error && <Note tone="err"><strong>{t('declined')}</strong> {error}</Note>}
      <div className="flex flex-col gap-2">
        <Button type="submit" disabled={!checkout.canConfirm} busy={isPaying}>{isPaying ? t('working') : label(money(cents))}</Button>
        {!checkout.canConfirm && !isPaying && isReady && <p className="text-center text-[14px] leading-5 text-mute">{t('fillCard')}</p>}
      </div>
      <p className="flex items-center justify-center gap-2 text-[14px] leading-5 text-mute"><NavIcon name="lock" accent="var(--link)" size={18} />{t('stripe')}</p>
    </form>
  )
}

export const StripeForm = ({ secret, ...rest }: Props) => {
  const t = useTranslations('plan.pay')
  const { isDark } = useTheme()
  const [isBroken, setIsBroken] = useState(false)
  useEffect(() => { getStripe().catch(() => { stripe = null; setIsBroken(true) }) }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- los colores se leen de la página y cambian con el modo oscuro
  const options = useMemo(() => ({ clientSecret: secret, elementsOptions: { appearance: stripeLook(), fonts: STRIPE_FONTS } }), [secret, isDark])
  if (isBroken) return <Note tone="err">{t('broken')}</Note>
  return (
    <CheckoutElementsProvider key={`${secret}${isDark}`} stripe={getStripe()} options={options}>
      <Fields {...rest} />
    </CheckoutElementsProvider>
  )
}
