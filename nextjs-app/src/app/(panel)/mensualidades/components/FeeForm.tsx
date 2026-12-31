import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { FeeInterface, FeeUnit } from '@/packages/types/FeesInterface'
import { Button } from '@/packages/ui/Button'
import { Chips, SelectField, TextField } from '@/packages/ui/Field'
import { isDay } from '@/packages/utils/dates'
import { centsOf, pesosOf } from '@/packages/utils/fees'

type Pick = 'week' | 'days15' | 'month' | 'year' | 'once' | 'class' | 'custom'
const PICKS: Pick[] = ['week', 'days15', 'month', 'year', 'once', 'class', 'custom']
const UNITS = ['day', 'week', 'month'] as const
type Next = { amount: number; unit: FeeUnit; count: number; dueOn: string | null }

const pickOf = (fee: FeeInterface | null): Pick => {
  if (!fee) return 'month'
  if (fee.unit === 'day') return fee.count === 15 ? 'days15' : 'custom'
  return fee.count === 1 ? fee.unit : 'custom'
}

// Cuánto y cada cuánto: cada coach cobra a su manera.
export const FeeForm = ({ fee, today, isSaving, onSave, onCancel }: { fee: FeeInterface | null; today: string; isSaving: boolean; onSave: (next: Next) => Promise<void>; onCancel?: () => void }) => {
  const t = useTranslations('fees')
  const common = useTranslations('common')
  const [amount, setAmount] = useState(fee ? pesosOf(fee.amount) : '')
  const [pick, setPick] = useState(pickOf(fee))
  const [count, setCount] = useState(String(fee?.count ?? 10))
  const [unit, setUnit] = useState<(typeof UNITS)[number]>(UNITS.find((u) => u === fee?.unit) ?? 'day')
  const [dueOn, setDueOn] = useState(fee?.dueOn ?? today)
  const cents = centsOf(amount)
  const every = pick === 'days15' ? { unit: 'day' as const, count: 15 } : pick === 'custom' ? { unit, count: Number(count) } : { unit: pick, count: 1 }
  const isCount = /^\d{1,3}$/.test(count) && every.count >= 1 && every.count <= 365
  const isReady = cents !== null && (pick !== 'custom' || isCount) && (pick === 'class' || isDay(dueOn))
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => {
      e.preventDefault()
      if (isReady && !isSaving) void onSave({ amount: cents, ...every, dueOn: pick === 'class' ? null : dueOn })
    }}>
      <TextField label={t('amountLabel')} inputMode="decimal" autoComplete="off" placeholder={t('amountExample')} value={amount} error={amount && cents === null ? t('badAmount') : undefined} onChange={(e) => setAmount(e.target.value)} />
      <div className="flex flex-col gap-1.5"><span className="text-[14px] leading-5 font-semibold">{t('everyLabel')}</span><Chips label={t('everyLabel')} value={pick} onPick={setPick} options={PICKS.map((p) => ({ value: p, label: t(`pick.${p}`) }))} /></div>
      {pick === 'custom' && (
        <div className="grid grid-cols-2 gap-2.5">
          <TextField label={t('each')} inputMode="numeric" autoComplete="off" value={count} error={isCount ? undefined : t('badCount')} onChange={(e) => setCount(e.target.value)} />
          <SelectField label={t('unitLabel')} value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)}>{UNITS.map((u) => <option key={u} value={u}>{t(`units.${u}`)}</option>)}</SelectField>
        </div>
      )}
      {pick === 'class' ? <p className="text-mute">{t('classHint')}</p> : <TextField label={t('nextLabel')} type="date" value={dueOn} error={isDay(dueOn) ? undefined : t('badDate')} onChange={(e) => setDueOn(e.target.value)} />}
      <div className="flex flex-wrap gap-2.5"><Button type="submit" busy={isSaving} disabled={!isReady}>{t('save')}</Button>{onCancel && <Button tone="quiet" onClick={onCancel}>{common('cancel')}</Button>}</div>
    </form>
  )
}
