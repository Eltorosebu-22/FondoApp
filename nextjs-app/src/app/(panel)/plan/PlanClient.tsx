'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useBillingStore } from '@/packages/hooks/useStore/useBillingStore'
import type { BillingInterface, Interval, PlanInterface } from '@/packages/types/BillingInterface'
import { Button } from '@/packages/ui/Button'
import { ConfirmDialog } from '@/packages/ui/Dialog'
import { Chips } from '@/packages/ui/Field'
import { Badge, Card, Meter, PageHeader } from '@/packages/ui/Layout'
import { openSubscription } from '@/packages/utils/billing'
import { dayOf, longDate } from '@/packages/utils/dates'
import { money, percent } from '@/packages/utils/text'
import { ChangeDialog } from './components/ChangeDialog'
import { CheckoutDialog } from './components/CheckoutDialog'
import { StatusNote } from './components/StatusNote'

export const PlanClient = ({ initial }: { initial: BillingInterface }) => {
  const t = useTranslations('plan')
  const store = useBillingStore(initial)
  const { billing, receipts, isActivating, isBusy, startQuote, startCard, startEnd, startReceipts } = store
  const { plans, plan, subscription, athletes, canTry, timezone } = billing
  const open = openSubscription(billing)
  const [interval, setInterval] = useState<Interval>(open?.interval ?? 'month')
  const [target, setTarget] = useState<PlanInterface | null>(null)
  const [ending, setEnding] = useState(false)
  const date = (at: string | null) => (at ? longDate(dayOf(at, timezone)) : '')
  const months = (p: PlanInterface) => (p.prices.month && p.prices.year ? Math.round(12 - p.prices.year / p.prices.month) : 0)
  const free = Math.min(...plans.map(months))

  const action = (p: PlanInterface) => {
    if (subscription?.isDisputed) return null
    if (open) {
      if (open.plan === p.code && open.interval === interval) return <Badge tone="now">{t('yours')}</Badge>
      if (open.nextPlan === p.code && open.nextInterval === interval) return <Badge>{t('next')}</Badge>
      return open.status === 'past_due' ? null : <Button tone="outline" onClick={() => setTarget(p)}>{t('changeTo', { name: p.name })}</Button>
    }
    if (canTry) return p.position === Math.min(...plans.map((x) => x.position)) ? <Button busy={isBusy('quote')} onClick={() => startQuote(p.code, 'month', '')}>{t('try')}</Button> : <p className="text-[14px] leading-5 text-mute">{t('afterTrial')}</p>
    return <Button tone="outline" busy={isBusy('quote')} onClick={() => startQuote(p.code, interval, '')}>{t('choose', { name: p.name })}</Button>
  }
  return (
    <>
      <PageHeader title={t('title')} actions={!canTry || open ? <Chips label={t('period')} value={interval} onPick={setInterval} options={[{ value: 'month', label: t('month') }, { value: 'year', label: free > 0 ? t('yearFree', { count: free }) : t('year') }]} /> : undefined} />
      {isActivating && <p role="status" className="rounded-card bg-surface px-6 py-4 font-semibold">{t('activating')}</p>}
      <StatusNote billing={billing} date={date} />
      {plan.code !== 'none' && <Card><div className="flex flex-wrap items-center justify-between gap-3 pb-2"><strong>{t('seats', { used: athletes, max: plan.maxAthletes })}</strong><span className="text-mute">{t('left', { count: Math.max(0, plan.maxAthletes - athletes) })}</span></div><Meter value={percent(athletes, plan.maxAthletes)} label={t('seats', { used: athletes, max: plan.maxAthletes })} /></Card>}
      <ul className="grid gap-4 lg:grid-cols-3">
        {plans.map((p) => {
          const shown: Interval = canTry && !open ? 'month' : interval
          return (
            <li key={p.code} className={`flex flex-col gap-3 rounded-card border-2 p-6 ${open?.plan === p.code ? 'border-primary' : 'border-surface'}`}>
              <h2>{p.name}</h2>
              <p><span className="wide text-[34px] leading-10">{p.prices[shown] === undefined ? '–' : money(p.prices[shown])}</span> <span className="text-mute">{t(shown === 'year' ? 'perYear' : 'perMonth')}</span></p>
              <ul className="flex flex-col gap-1"><li>{t('athletes', { count: p.maxAthletes })}</li><li>{p.maxWorkouts === null ? t('workoutsFree') : t('workouts', { count: p.maxWorkouts })}</li></ul>
              <div className="mt-auto pt-2">{action(p)}</div>
            </li>
          )
        })}
      </ul>
      <p className="text-mute">{t('footnote')}</p>
      {subscription && !subscription.rejectedReason && (
        <Card title={t('manage')}>
          <div className="flex flex-wrap gap-2.5">
            {open && <Button tone="quiet" busy={isBusy('card')} onClick={startCard}>{t('card')}</Button>}
            <Button tone="quiet" busy={isBusy('receipts')} onClick={startReceipts}>{t('receipts')}</Button>
            {open && (open.isEnding ? <Button tone="outline" busy={isBusy('end')} onClick={() => startEnd(false)}>{t('resume')}</Button> : <Button tone="danger" onClick={() => setEnding(true)}>{t('cancel')}</Button>)}
          </div>
          {receipts && (receipts.length ? <ul className="pt-4">{receipts.map((r) => <li key={r.date + r.amount_cents} className="flex flex-wrap items-center justify-between gap-3 border-t border-surface py-3"><span>{date(r.date)}</span><strong className="tabular-nums">{money(r.amount_cents)}</strong><Badge tone={r.status === 'paid' ? 'ok' : 'warn'}>{t(r.status === 'paid' ? 'paid' : 'unpaid')}</Badge>{r.pdf && <a href={r.pdf} target="_blank" rel="noreferrer" className="font-semibold text-primary underline underline-offset-4">{t('download')}</a>}</li>)}</ul> : <p className="pt-4 text-mute">{t('noReceipts')}</p>)}
        </Card>
      )}
      <CheckoutDialog store={store} date={date} />
      {target && open && <ChangeDialog key={target.code + interval} plan={target} interval={interval} store={store} date={date} onClose={() => setTarget(null)} />}
      <ConfirmDialog open={ending} onClose={() => setEnding(false)} title={t('cancelTitle')} text={t('cancelText', { date: date(open?.status === 'trialing' ? open.trialEndsAt : open?.periodEnd ?? null) })} confirm={t('cancel')} busy={isBusy('end')} onConfirm={async () => { if (await startEnd(true)) setEnding(false) }} />
    </>
  )
}
