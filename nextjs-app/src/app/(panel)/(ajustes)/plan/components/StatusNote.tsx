'use client'

import { useTranslations } from 'next-intl'
import type { BillingInterface } from '@/packages/types/BillingInterface'
import { openSubscription } from '@/packages/utils/billing'
import { money } from '@/packages/utils/text'

export const StatusNote = ({ billing, date }: { billing: BillingInterface; date: (at: string | null) => string }) => {
  const t = useTranslations('plan.status')
  const { plans, plan, subscription, canTry } = billing
  const open = openSubscription(billing)
  const nameOf = (code: string | null) => plans.find((p) => p.code === code)?.name ?? ''
  const priceOf = (code: string, interval: 'month' | 'year') => money(plans.find((p) => p.code === code)?.prices[interval] ?? 0)
  const lines: { text: string; isBad?: boolean }[] = []
  if (subscription?.isDisputed) lines.push({ text: t('disputed'), isBad: true })
  else if (subscription?.rejectedReason) lines.push({ text: t('usedCard'), isBad: true })
  if (plan.source === 'courtesy') lines.push({ text: plan.endsAt ? t('courtesy', { name: nameOf(plan.code), date: date(plan.endsAt) }) : t('courtesyOpen', { name: nameOf(plan.code) }) })
  if (open?.status === 'past_due') lines.push({ text: open.graceUntil ? t('dueGrace', { date: date(open.graceUntil) }) : t('due'), isBad: true })
  else if (open?.isEnding) lines.push({ text: t('ending', { name: nameOf(open.plan), date: date(open.status === 'trialing' ? open.trialEndsAt : open.periodEnd) }) })
  else if (open?.status === 'trialing') lines.push({ text: t('trial', { date: date(open.trialEndsAt), amount: priceOf(open.plan, open.interval) }) })
  else if (open) lines.push({ text: t('active', { name: nameOf(open.plan), date: date(open.periodEnd) }) })
  if (open?.nextPlan && !open.isEnding) lines.push({ text: t('next', { name: nameOf(open.nextPlan), date: date(open.periodEnd) }) })
  if (plan.code === 'none' && !open && !lines.length) lines.push({ text: canTry ? t('start') : t('none') })
  return lines.map((line) => <p key={line.text} role={line.isBad ? 'alert' : undefined} className={`rounded-card px-6 py-4 ${line.isBad ? 'bg-err text-err-ink' : 'bg-soft'}`}>{line.text}</p>)
}
