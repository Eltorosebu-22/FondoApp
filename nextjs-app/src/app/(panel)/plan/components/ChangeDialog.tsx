'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { useBillingStore } from '@/packages/hooks/useStore/useBillingStore'
import type { Interval, PlanInterface } from '@/packages/types/BillingInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { changesNow, openSubscription } from '@/packages/utils/billing'
import { money } from '@/packages/utils/text'
import { Accept } from './Accept'

type Props = { plan: PlanInterface; interval: Interval; store: ReturnType<typeof useBillingStore>; date: (at: string | null) => string; onClose: () => void }
export const ChangeDialog = ({ plan, interval, store, date, onClose }: Props) => {
  const t = useTranslations('plan')
  const [ok, setOk] = useState(false)
  const { billing, isBusy, startChange } = store
  const open = openSubscription(billing)
  const amount = `${money(plan.prices[interval] ?? 0)} ${t(interval === 'year' ? 'perYear' : 'perMonth')}`
  const isNow = changesNow(billing, plan, interval)
  const tooMany = billing.athletes - plan.maxAthletes
  const text = !isNow ? t('change.later', { date: date(open?.periodEnd ?? null), amount }) : open?.status === 'trialing' ? t('change.endsTrial', { amount }) : t('change.now', { amount })
  return (
    <Dialog open onClose={onClose} title={t('changeTo', { name: plan.name })}>
      <p>{text}</p>
      {tooMany > 0 && <p className="rounded-field bg-warn px-4 py-3 text-warn-ink">{t('change.tooMany', { max: plan.maxAthletes, count: tooMany })}</p>}
      <Accept text={t('change.accept', { amount })} checked={ok} onAccept={setOk} />
      <Button disabled={!ok} busy={isBusy('change')} onClick={async () => { if (await startChange(plan.code, interval)) onClose() }}>{t('change.confirm')}</Button>
    </Dialog>
  )
}
