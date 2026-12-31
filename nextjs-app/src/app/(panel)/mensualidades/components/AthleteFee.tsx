import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { useFeesStore } from '@/packages/hooks/useStore/useFeesStore'
import { PAYMENTS_SHOWN } from '@/packages/supabase/services/apiFees'
import type { FeeAthleteInterface } from '@/packages/types/FeesInterface'
import { Button, IconButton } from '@/packages/ui/Button'
import { ConfirmButton } from '@/packages/ui/ConfirmButton'
import { Skeleton } from '@/packages/ui/Layout'
import { Note } from '@/packages/ui/Note'
import { longDate } from '@/packages/utils/dates'
import { feeState } from '@/packages/utils/fees'
import { firstName, money } from '@/packages/utils/text'
import { FeeForm } from './FeeForm'
import { PaymentForm } from './PaymentForm'
import { useFeeText } from './useFeeText'

type Props = { athlete: FeeAthleteInterface; store: ReturnType<typeof useFeesStore>; canEdit: boolean; onClose: () => void }

export const AthleteFee = ({ athlete, store, canEdit, onClose }: Props) => {
  const t = useTranslations('fees')
  const common = useTranslations('common')
  const { data: { today }, history, isBusy } = store
  const text = useFeeText(today)
  const [isEditing, setIsEditing] = useState(false)
  const { fee } = athlete
  const { status } = feeState(fee, today)
  const payments = history?.athleteId === athlete.id ? history.list : null
  const showForm = isEditing || !fee
  return (
    <>
      <div className="hidden items-start justify-between gap-3 xl:flex"><h2 className="text-[20px] leading-[26px]">{athlete.name}</h2><IconButton icon="close" label={common('close')} onClick={onClose} /></div>
      {fee && <p aria-live="polite">{text.amount(fee)}. {text.when(fee)}.</p>}
      {fee && status === 'due' && <Note tone="err">{text.owes(fee)}. {t('stillSees', { name: firstName(athlete.name) })}</Note>}
      {fee && fee.credit > 0 && <p className="font-semibold">{t('credit', { amount: money(fee.credit) })}</p>}
      {!canEdit ? <p className="text-mute">{common('plan.needed')}</p> : showForm
        ? <FeeForm key={fee?.version ?? 0} fee={fee} today={today} isSaving={isBusy('fee')} onCancel={fee ? () => setIsEditing(false) : undefined} onSave={async (next) => { if (await store.startSet(athlete, next)) setIsEditing(false) }} />
        : <>
          {status === 'settled' ? <p>{t('settledHint')}</p> : <PaymentForm key={fee.version} fee={fee} today={today} isSaving={isBusy('pay')} onPay={(payment) => store.startPay(athlete, payment)} />}
          <Button small tone="text" className="self-start" onClick={() => setIsEditing(true)}>{t('edit')}</Button>
        </>}
      {canEdit && isEditing && fee && <div><ConfirmButton small label={t('remove')} title={t('removeTitle', { name: firstName(athlete.name) })} text={t('removeText')} busy={isBusy('remove')} onConfirm={async () => { if (await store.startRemove(athlete)) setIsEditing(false) }} /></div>}
      <section>
        <h3 className="pb-2 font-bold">{t('history')}</h3>
        {payments === null ? <div role="status" aria-label={common('loading')}><Skeleton className="h-14" /></div>
          : payments === 'failed' ? <div className="flex flex-wrap items-center gap-3"><p role="alert">{common('error.section')}</p><Button small tone="outline" onClick={() => store.startHistory(athlete.id)}>{common('error.retry')}</Button></div>
            : !payments.length ? <p className="text-mute">{t('noPayments')}</p>
              : <ul>{payments.map((p) => (
                <li key={p.id} className="flex min-h-14 items-center justify-between gap-3 border-t border-surface py-2">
                  <span><strong className={`block tabular-nums ${p.isVoided ? 'line-through' : ''}`}>{money(p.amount)}</strong><span className="block text-[14px] leading-5 text-mute">{p.isVoided && `${t('voidedMark')} · `}{longDate(p.paidOn)}, {t(`method.${p.method}`).toLowerCase()}</span></span>
                  {canEdit && !p.isVoided && <ConfirmButton small label={t('void')} title={t('voidTitle', { amount: money(p.amount), date: longDate(p.paidOn) })} text={t('voidText')} busy={isBusy(p.id)} onConfirm={() => store.startVoid(athlete, p)} />}
                </li>
              ))}{payments.length === PAYMENTS_SHOWN && <li className="border-t border-surface pt-3 text-[14px] leading-5 text-mute">{t('latest', { count: PAYMENTS_SHOWN })}</li>}</ul>}
      </section>
    </>
  )
}
