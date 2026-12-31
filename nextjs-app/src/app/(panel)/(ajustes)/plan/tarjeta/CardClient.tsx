'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { useBillingStore } from '@/packages/hooks/useStore/useBillingStore'
import type { BillingInterface } from '@/packages/types/BillingInterface'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { Skeleton } from '@/packages/ui/Layout'
import { Note } from '@/packages/ui/Note'
import { openSubscription } from '@/packages/utils/billing'
import { BackLink } from '../components/BackLink'
import { StripeForm } from '../components/StripeForm'

export const CardClient = ({ initial }: { initial: BillingInterface }) => {
  const t = useTranslations('plan')
  const { billing, secret, startCard } = useBillingStore(initial)
  const [state, setState] = useState<'loading' | 'failed' | 'done'>('loading')
  const isDue = openSubscription(billing)?.status === 'past_due'
  const ask = async () => { setState('loading'); if (!(await startCard())) setState('failed') }
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    void startCard().then((done) => { if (!done) setState('failed') })
  }, [startCard])
  return (
    <>
      <BackLink />
      <h2 className="title">{t('card')}</h2>
      <section className="flex w-full max-w-[560px] flex-col gap-5 rounded-card border border-surface bg-bg p-5 sm:p-7">
        {state === 'done' ? (
          <><Note tone="ok" live>{t(isDue ? 'newCard.doneDue' : 'newCard.done')}</Note><ButtonLink href="/plan?tarjeta=nueva">{t('back')}</ButtonLink></>
        ) : state === 'failed' ? (
          <><Note tone="err">{t('pay.broken')}</Note><Button onClick={ask}>{t('newCard.retry')}</Button></>
        ) : (
          <>
            <p>{t(isDue ? 'newCard.textDue' : 'newCard.text')}</p>
            {secret ? <StripeForm secret={secret} returnTo="/plan" label={() => t('newCard.save')} onDone={() => setState('done')} /> : <Skeleton className="h-64" />}
          </>
        )}
      </section>
    </>
  )
}
