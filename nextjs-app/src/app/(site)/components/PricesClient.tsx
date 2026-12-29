'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { PublicPriceInterface } from '@/packages/types/BillingInterface'
import { ButtonLink } from '@/packages/ui/Button'
import { money } from '@/packages/utils/text'

const FEATURED = 'pro'
export const PricesClient = ({ plans }: { plans: PublicPriceInterface[] }) => {
  const t = useTranslations('landing.prices')
  const [yearly, setYearly] = useState(false)
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-5">
        <h2 className="wide text-[34px] leading-9 lg:text-[48px] lg:leading-[52px]">{t('title')}</h2>
        {plans.length > 0 && (
          <div role="group" aria-label={t('period')} className="flex max-w-full rounded-full bg-surface p-1">
            {[false, true].map((year) => (
              <button key={String(year)} type="button" aria-pressed={yearly === year} onClick={() => setYearly(year)} className={`min-h-12 rounded-full px-5 font-bold transition-colors duration-200 ease-brand ${yearly === year ? 'bg-primary text-on-primary' : ''}`}>{t(year ? 'year' : 'month')}</button>
            ))}
          </div>
        )}
      </div>
      {plans.length === 0 && <p className="rounded-card bg-soft p-7">{t('missing')}</p>}
      <ul className="grid gap-4 lg:grid-cols-3">
        {plans.map((plan) => {
          const featured = plan.code === FEATURED
          const hasTrial = plan.code === 'starter' && !yearly // ADR-058
          return (
            <li key={plan.code} className={`flex flex-col gap-3.5 rounded-card p-7 ${featured ? 'on-night bg-side text-white max-lg:order-first' : 'bg-soft'}`}>
              <h3 className="text-[22px] leading-7 font-bold">{plan.name}</h3>
              <p>
                <span className="wide block text-[38px] leading-[42px] tabular-nums">{money(yearly ? plan.price_year_cents : plan.price_month_cents)}</span>
                <span className={featured ? '' : 'text-mute'}>{t(yearly ? 'perYear' : 'perMonth')}</span>
              </p>
              <p className="font-semibold">{t('athletes', { count: plan.max_athletes })}<br />{t('workouts')}{hasTrial && <><br />{t('trial')}</>}</p>
              <ButtonLink href="/crear-cuenta" prefetch={false} tone={featured ? 'now' : 'primary'} className="mt-auto">{t(hasTrial ? 'try' : 'choose', { name: plan.name })}</ButtonLink>
            </li>
          )
        })}
      </ul>
      {plans.length > 0 && <p className="text-mute">{t('note')} {t('trialNote')}</p>}
    </>
  )
}
