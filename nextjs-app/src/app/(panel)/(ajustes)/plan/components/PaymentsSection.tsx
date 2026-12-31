'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import type { CardInterface, PaymentInterface, PaymentsInterface, PlanInterface } from '@/packages/types/BillingInterface'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { Badge, Skeleton, type BadgeTone } from '@/packages/ui/Layout'
import { SettingRow } from '@/packages/ui/SettingRow'
import { capital } from '@/packages/utils/dates'
import { money } from '@/packages/utils/text'

const FIRST = 6
const TONES: Record<PaymentInterface['status'], BadgeTone> = { paid: 'ok', refunded: 'plain', disputed: 'warn', failed: 'err', pending: 'warn', void: 'off' }
const BRANDS: Record<string, string> = { amex: 'American Express', diners: 'Diners Club', jcb: 'JCB', unionpay: 'UnionPay' }

export const PaymentsSection = ({ payments, hasCard, plans, date, onLoad }: { payments: PaymentsInterface | 'failed' | null; hasCard: boolean; plans: PlanInterface[]; date: (at: string) => string; onLoad: () => Promise<void> }) => {
  const t = useTranslations('plan')
  const [isAll, setIsAll] = useState(false)
  const [isRetrying, setIsRetrying] = useState(false)
  // Al volver de cambiar la tarjeta, Stripe tarda unos segundos en usarla: se pregunta otra vez.
  useEffect(() => {
    void onLoad()
    if (!window.location.search.includes('tarjeta=nueva')) return
    const again = setTimeout(() => void onLoad(), 5000)
    return () => clearTimeout(again)
  }, [onLoad])
  const retry = async () => { setIsRetrying(true); await onLoad(); setIsRetrying(false) }

  const cardName = (card: CardInterface) => t('cardName', { brand: BRANDS[card.brand] ?? capital(card.brand), last4: card.last4 })
  const what = (p: PaymentInterface) => {
    if (!p.plan) return t('paymentOther')
    const plan = t('paymentPlan', { plan: plans.find((x) => x.code === p.plan)?.name ?? capital(p.plan), interval: p.interval ?? 'other' }).trim()
    return p.is_change ? t('paymentChange', { plan }) : plan
  }
  const data = payments === 'failed' ? null : payments
  const list = data?.payments ?? []
  return (
    <section className="rounded-card border border-surface bg-bg px-[26px] py-3">
      <h3 className="sr-only">{t('manage')}</h3>
      {hasCard && <div className="border-b border-surface"><SettingRow title={data?.card ? t('cardOn', { card: cardName(data.card) }) : t('cardTitle')} text={t('cardText')}><ButtonLink small tone="outline" href="/plan/tarjeta">{t('card')}</ButtonLink></SettingRow></div>}
      <SettingRow title={t('paymentsTitle')} text={t('paymentsText')} />
      {payments === null && <div role="status" aria-label={t('loading')} className="pb-4"><Skeleton className="h-[60px]" /></div>}
      {payments === 'failed' && <div className="flex flex-wrap items-center justify-between gap-3 pb-4"><p role="alert">{t('paymentsFailed')}</p><Button small tone="outline" busy={isRetrying} onClick={retry}>{t('retry')}</Button></div>}
      {data && !list.length && <p className="pb-5 text-mute">{t('noPayments')}</p>}
      {list.length > 0 && (
        <ul>
          {list.slice(0, isAll ? undefined : FIRST).map((p) => (
            <li key={p.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-t border-surface py-3 sm:grid-cols-[1fr_auto_170px_96px]">
              <div className="min-w-0">
                <strong className="block">{what(p)}</strong>
                <span className="block text-mute">{date(p.date)}{p.card && ` · ${cardName(p.card)}`}</span>
                {p.status !== 'refunded' && p.refunded_cents > 0 && <span className="block text-mute">{t('refundedPart', { amount: money(p.refunded_cents) })}</span>}
              </div>
              <strong className="text-right tabular-nums">{money(p.amount_cents)}</strong>
              <div className="sm:text-right"><Badge tone={TONES[p.status]}>{t(`payment.${p.status}`)}</Badge></div>
              {p.url && <a href={p.url} target="_blank" rel="noreferrer" aria-label={t('receiptOf', { date: date(p.date) })} className="flex min-h-11 items-center justify-end font-semibold text-link underline underline-offset-4">{t('receipt')}</a>}
            </li>
          ))}
        </ul>
      )}
      {!isAll && list.length > FIRST && <div className="border-t border-surface py-3"><Button small tone="outline" onClick={() => setIsAll(true)}>{t('more')}</Button></div>}
    </section>
  )
}
