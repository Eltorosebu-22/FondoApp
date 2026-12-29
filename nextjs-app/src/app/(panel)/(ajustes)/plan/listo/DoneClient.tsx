'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState, type ReactNode } from 'react'
import { useBillingStore } from '@/packages/hooks/useStore/useBillingStore'
import type { BillingInterface } from '@/packages/types/BillingInterface'
import { ButtonLink } from '@/packages/ui/Button'
import { PlanPyramid } from '@/packages/ui/PlanPyramid'
import { openSubscription } from '@/packages/utils/billing'
import { dayOf, longDate } from '@/packages/utils/dates'
import { money } from '@/packages/utils/text'

const Screen = ({ level, title, text, children, night, busy }: { level: number; title: string; text: string; children?: ReactNode; night?: boolean; busy?: boolean }) => (
  <section role="status" aria-busy={busy} className={`flex flex-col items-center gap-5 rounded-card px-6 py-14 text-center ${night ? 'on-night bg-night text-white' : 'bg-bg'}`}>
    <span className={busy ? 'animate-pulse' : ''}><PlanPyramid level={level} onNight={night} size={112} /></span>
    <h2 className="title">{title}</h2><p className={`max-w-[44ch] ${night ? '' : 'text-mute'}`}>{text}</p>
    {children && <div className="flex flex-wrap justify-center gap-2.5">{children}</div>}
  </section>
)

export const DoneClient = ({ initial, before }: { initial: BillingInterface; before: string | null }) => {
  const t = useTranslations('plan.done')
  const { billing, startWaiting, startMenuSync } = useBillingStore(initial)
  const [isSlow, setIsSlow] = useState(false)
  // Stripe avisa aparte: hasta que llega la suscripción nueva solo se ve la anterior, si la hubo.
  const sub = billing.subscription?.id === before ? null : billing.subscription
  const isWaiting = !sub
  useEffect(() => {
    if (!isWaiting) return
    const stop = new AbortController()
    void startWaiting(before, stop.signal).then((arrived) => { if (!arrived && !stop.signal.aborted) setIsSlow(true) })
    return () => stop.abort()
  }, [isWaiting, before, startWaiting])

  useEffect(() => { if (!isWaiting) startMenuSync() }, [isWaiting, startMenuSync])

  if (!sub) return isSlow
    ? <Screen level={1} title={t('slow')} text={t('slowText')}><ButtonLink href="/plan">{t('see')}</ButtonLink></Screen>
    : <Screen busy level={2} title={t('waiting')} text={t('waitingText')} />
  const open = openSubscription(billing)
  const plan = billing.plans.find((p) => p.code === open?.plan)
  if (!open || !plan) return <Screen level={0} title={t('rejected')} text={t(sub.rejectedReason ? 'rejectedText' : 'failedText')}><ButtonLink href="/plan">{t('choose')}</ButtonLink></Screen>
  const isTrial = open.status === 'trialing'
  const at = isTrial ? open.trialEndsAt : open.periodEnd
  const date = at ? longDate(dayOf(at, billing.timezone)) : ''
  return (
    <Screen night level={plan.position} title={t(isTrial ? 'trial' : 'ready', { name: plan.name })} text={t(isTrial ? 'trialText' : 'readyText', { date, amount: money(plan.prices[open.interval] ?? 0), count: plan.maxAthletes })}>
      <ButtonLink tone="now" href="/atletas">{t('athletes')}</ButtonLink><ButtonLink tone="onColor" href="/plan">{t('see')}</ButtonLink>
    </Screen>
  )
}
