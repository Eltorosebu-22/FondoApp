import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaReadPaymentsOf, supaRecordPayment, supaRemoveFee, supaSetFee, supaVoidPayment } from '@/packages/supabase/services/apiFees'
import { feesSlice } from '@/packages/store/slices/fees.slice'
import type { AthletePaymentInterface, FeeAthleteInterface, FeeInterface, FeesInterface, NewPaymentInterface } from '@/packages/types/FeesInterface'
import { unwrap, type AppError } from '@/packages/utils/result'
import { firstName, money } from '@/packages/utils/text'
import { useSection } from './useSection'

type History = { athleteId: string; list: AthletePaymentInterface[] | 'failed' }

export const useFeesStore = (initial: FeesInterface) => {
  const t = useTranslations('fees')
  const router = useRouter()
  const { data, save, isBusy, notify } = useSection(feesSlice, (s) => s.fees.data, initial)
  const [history, setHistory] = useState<History | null>(null)

  const startHistory = useCallback(async (athleteId: string) => {
    const { data: list } = await supaReadPaymentsOf(browserDb(), athleteId)
    setHistory({ athleteId, list: list ?? 'failed' })
  }, [])
  // Si cambió en otro equipo no se anota nada: se trae lo último para revisarlo.
  const change = (key: string, athlete: FeeAthleteInterface, action: () => Promise<void>) => save(key, async () => {
    try { await action() } catch (error) {
      if ((error as AppError).code === 'PT409') router.refresh()
      throw error
    } finally { void startHistory(athlete.id) }
  })
  const name = (athlete: FeeAthleteInterface) => firstName(athlete.name)

  const startSet = (athlete: FeeAthleteInterface, fee: Pick<FeeInterface, 'amount' | 'unit' | 'count' | 'dueOn'>) => change('fee', athlete, async () => {
    unwrap(await supaSetFee(browserDb(), athlete.id, fee, athlete.fee?.version ?? null))
    notify(t('saved', { name: name(athlete) }))
  })
  const startRemove = (athlete: FeeAthleteInterface) => change('remove', athlete, async () => {
    unwrap(await supaRemoveFee(browserDb(), athlete.id))
    notify(t('removed', { name: name(athlete) }))
  })
  const startPay = (athlete: FeeAthleteInterface, payment: NewPaymentInterface) => change('pay', athlete, async () => {
    unwrap(await supaRecordPayment(browserDb(), athlete.id, payment, athlete.fee?.version ?? 0))
    notify(t('paid', { amount: money(payment.amount), name: name(athlete) }))
  })
  const startVoid = (athlete: FeeAthleteInterface, payment: AthletePaymentInterface) => change(payment.id, athlete, async () => {
    const isBack = unwrap(await supaVoidPayment(browserDb(), payment.id))
    notify(t(isBack || !athlete.fee ? 'voided' : 'voidedCheck'))
  })
  return { data, history, isBusy, startHistory, startSet, startRemove, startPay, startVoid }
}
