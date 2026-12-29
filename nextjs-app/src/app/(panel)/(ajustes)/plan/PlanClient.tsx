'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useBillingStore } from '@/packages/hooks/useStore/useBillingStore'
import type { BillingInterface, Interval, PlanInterface } from '@/packages/types/BillingInterface'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { ConfirmDialog } from '@/packages/ui/Dialog'
import { Icon } from '@/packages/ui/Icon'
import { Badge } from '@/packages/ui/Layout'
import { SettingRow } from '@/packages/ui/SettingRow'
import { PlanPyramid } from '@/packages/ui/PlanPyramid'
import { Segmented } from '@/packages/ui/Segmented'
import { openSubscription } from '@/packages/utils/billing'
import { dayOf, longDate } from '@/packages/utils/dates'
import { money, percent } from '@/packages/utils/text'
import { ChangeDialog } from './components/ChangeDialog'
import { StatusNote } from './components/StatusNote'

export const PlanClient = ({ initial }: { initial: BillingInterface }) => {
  const t = useTranslations('plan')
  const store = useBillingStore(initial)
  const { billing, receipts, isBusy, startEnd, startReceipts } = store
  const { plans, plan, subscription, athletes, canTry, timezone } = billing
  const open = openSubscription(billing)
  const [interval, setInterval] = useState<Interval>(open?.interval ?? 'month')
  const [target, setTarget] = useState<PlanInterface | null>(null)
  const [ending, setEnding] = useState(false)
  const date = (at: string | null) => (at ? longDate(dayOf(at, timezone)) : '')
  const months = (p: PlanInterface) => (p.prices.month && p.prices.year ? Math.round(12 - p.prices.year / p.prices.month) : 0)
  const free = Math.min(...plans.map(months))

  // La prueba gratis solo existe con Starter mensual (ADR-058). Lo demás se paga desde hoy.
  const hasTrial = (p: PlanInterface) => canTry && !open && interval === 'month' && p.code === 'starter'

  const isMine = (p: PlanInterface) => open?.plan === p.code && open.interval === interval
  const action = (p: PlanInterface) => {
    if (subscription?.isDisputed) return null
    if (open) {
      if (isMine(p)) return <p className="flex min-h-12 items-center justify-center gap-2 font-bold"><Icon name="check" className="text-now" />{t('yours')}</p>
      if (open.nextPlan === p.code && open.nextInterval === interval) return <p className="flex min-h-12 items-center justify-center"><Badge>{t('next')}</Badge></p>
      return open.status === 'past_due' ? null : <Button onClick={() => setTarget(p)}>{t('changeTo', { name: p.name })}</Button>
    }
    return <ButtonLink href={`/plan/pagar?plan=${p.code}&cada=${interval}`}>{hasTrial(p) ? t('try') : t('choose', { name: p.name })}</ButtonLink>
  }
  const seats = t('seats', { used: athletes, max: plan.maxAthletes })
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3"><h2 className="title">{t('title')}</h2><Segmented label={t('period')} value={interval} onPick={setInterval} options={[{ value: 'month', label: t('month') }, { value: 'year', label: free > 0 ? t('yearFree', { count: free }) : t('year') }]} /></header>
      <StatusNote billing={billing} date={date} />
      {plan.code !== 'none' && (
        <section className="rounded-card bg-surface px-[26px] py-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-[20px] leading-[26px] font-bold">{seats}</h3><strong>{t('left', { count: Math.max(0, plan.maxAthletes - athletes) })}</strong></div>
          <div role="img" aria-label={seats} className="mt-4 h-4 overflow-hidden rounded-lg bg-bg"><div className="h-4 rounded-lg bg-link" style={{ width: `${Math.min(100, percent(athletes, plan.maxAthletes))}%` }} /></div>
        </section>
      )}
      <ul className="grid gap-4 md:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
        {plans.map((p) => (
          <li key={p.code} className={`flex flex-col gap-3.5 rounded-card p-7 md:p-5 lg:p-7 xl:p-6 ${isMine(p) ? 'on-night bg-night text-white' : 'border border-surface bg-bg'}`}>
            <div className="flex items-center justify-between gap-3"><h3 className="text-[22px] leading-7 font-bold">{p.name}</h3><PlanPyramid level={p.position} onNight={isMine(p)} size={44} /></div>
            <p><span className="wide block text-[34px] leading-10 tabular-nums">{p.prices[interval] === undefined ? '–' : money(p.prices[interval])}</span><span className={isMine(p) ? '' : 'text-mute'}>{t(interval === 'year' ? 'perYear' : 'perMonth')}</span></p>
            <ul className="font-semibold"><li>{t('athletes', { count: p.maxAthletes })}</li><li>{p.maxWorkouts === null ? t('workoutsFree') : t('workouts', { count: p.maxWorkouts })}</li></ul>
            <div className="mt-auto flex flex-col gap-2 pt-3">{action(p)}{canTry && !open && <p className="text-center text-[14px] leading-5 text-mute">{t(hasTrial(p) ? 'payLater' : 'payToday')}</p>}</div>
          </li>
        ))}
      </ul>
      <p className="text-mute">{t('footnote')}</p>
      {subscription && !subscription.rejectedReason && (
        <section className="rounded-card border border-surface bg-bg px-[26px] py-3">
          <h3 className="sr-only">{t('manage')}</h3>
          {open && <SettingRow title={t('cardTitle')} text={t('cardText')}><ButtonLink small tone="outline" href="/plan/tarjeta">{t('card')}</ButtonLink></SettingRow>}
          <div className={open ? 'border-t border-surface' : ''}><SettingRow title={t('receiptsTitle')} text={t('receiptsText')}>{!receipts && <Button small tone="outline" busy={isBusy('receipts')} onClick={startReceipts}>{t('receipts')}</Button>}</SettingRow></div>
          {receipts && (receipts.length ? <ul className="pb-3">{receipts.map((r) => <li key={r.date + r.amount_cents} className="flex min-h-[60px] flex-wrap items-center justify-between gap-3 border-t border-surface py-3"><span>{date(r.date)}</span><strong className="tabular-nums">{money(r.amount_cents)}</strong><Badge tone={r.status === 'paid' ? 'ok' : 'warn'}>{t(r.status === 'paid' ? 'paid' : 'unpaid')}</Badge>{r.pdf && <a href={r.pdf} target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-semibold text-link underline underline-offset-4">{t('download')}</a>}</li>)}</ul> : <p className="pb-5 text-mute">{t('noReceipts')}</p>)}
        </section>
      )}
      {open && <div>{open.isEnding ? <Button busy={isBusy('end')} onClick={() => startEnd(false)}>{t('resume')}</Button> : <Button tone="danger" onClick={() => setEnding(true)}>{t('cancel')}</Button>}</div>}
      {target && open && <ChangeDialog key={target.code + interval} plan={target} interval={interval} store={store} date={date} onClose={() => setTarget(null)} />}
      <ConfirmDialog open={ending} onClose={() => setEnding(false)} title={t('cancelTitle')} text={t('cancelText', { date: date(open?.status === 'trialing' ? open.trialEndsAt : open?.periodEnd ?? null) })} confirm={t('cancel')} keep={t('keep')} busy={isBusy('end')} onConfirm={async () => { if (await startEnd(true)) setEnding(false) }} />
    </>
  )
}
