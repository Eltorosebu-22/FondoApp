import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { FeeInterface, NewPaymentInterface, PaymentMethod } from '@/packages/types/FeesInterface'
import { Button } from '@/packages/ui/Button'
import { Chips, RadioCards, TextField } from '@/packages/ui/Field'
import { isDay } from '@/packages/utils/dates'
import { centsOf, expires, pesosOf, previewPayment } from '@/packages/utils/fees'
import { money } from '@/packages/utils/text'

const METHODS: PaymentMethod[] = ['transfer', 'cash', 'other']

export const PaymentForm = ({ fee, today, isSaving, onPay }: { fee: FeeInterface; today: string; isSaving: boolean; onPay: (payment: NewPaymentInterface) => Promise<boolean> }) => {
  const t = useTranslations('fees')
  // El mismo id aunque se vuelva a tocar: un reintento no anota dos veces.
  const [id] = useState(() => crypto.randomUUID())
  const [amount, setAmount] = useState(pesosOf(fee.amount - fee.credit))
  const [paidOn, setPaidOn] = useState(today)
  const [method, setMethod] = useState<PaymentMethod>('transfer')
  const [rest, setRest] = useState<'owes' | 'complete'>('owes')
  const [chosen, setChosen] = useState<string | null>(null) // null = la que toca
  const cents = centsOf(amount)
  const isComplete = rest === 'complete'
  const next = cents ? previewPayment(fee, cents, isComplete) : null
  const nextDue = chosen ?? next?.dueOn ?? null
  const isReady = cents !== null && isDay(paidOn) && paidOn <= today && (chosen === null || isDay(chosen))
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => {
      e.preventDefault()
      if (!isReady || !next || isSaving) return
      void onPay({ id, amount: cents, paidOn, method, isComplete: isComplete && next.missing > 0, nextDue: chosen !== next.dueOn ? chosen : null })
    }}>
      <div className="grid grid-cols-2 gap-2.5">
        <TextField label={t('paidLabel')} inputMode="decimal" autoComplete="off" value={amount} error={cents === null ? t('badAmount') : undefined} onChange={(e) => setAmount(e.target.value)} />
        <TextField label={t('date')} type="date" max={today} value={paidOn} error={!isDay(paidOn) || paidOn > today ? t('badDate') : undefined} onChange={(e) => setPaidOn(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5"><span className="text-[14px] leading-5 font-semibold">{t('how')}</span><Chips label={t('how')} value={method} onPick={setMethod} options={METHODS.map((m) => ({ value: m, label: t(`method.${m}`) }))} /></div>
      {next && next.missing > 0 && <RadioCards legend={t('short')} name="rest" value={rest} onPick={setRest} options={[{ value: 'owes', label: t('owes', { amount: money(next.missing) }), text: t('owesText') }, { value: 'complete', label: t('complete'), text: t('completeText') }]} />}
      {next && next.missing === 0 && next.credit > 0 && <p>{t('extra', { amount: money(next.credit) })}</p>}
      {expires(fee.unit) && nextDue !== null && <TextField label={t('nextLabel')} type="date" hint={t('nextHint')} value={nextDue} error={isDay(nextDue) ? undefined : t('badDate')} onChange={(e) => setChosen(e.target.value)} />}
      <Button type="submit" busy={isSaving} disabled={!isReady}>{cents ? t('pay', { amount: money(cents) }) : t('payEmpty')}</Button>
    </form>
  )
}
