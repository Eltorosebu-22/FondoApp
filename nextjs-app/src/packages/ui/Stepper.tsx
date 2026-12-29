'use client'

import { useTranslations } from 'next-intl'
import { IconButton } from './Button'

type Props = { label: string; value: number; text?: string; min?: number; max?: number; step?: number; onStep: (value: number) => void; inline?: boolean }

export const Stepper = ({ label, value, text, min = 0, max = 100, step = 1, onStep, inline }: Props) => {
  const t = useTranslations('common.stepper')
  return (
    <div role="group" aria-label={label} className={inline ? 'flex items-center justify-between gap-3 border-t border-surface py-2' : 'flex flex-col gap-1.5'}>
      <span className={inline ? 'font-semibold' : 'text-[14px] leading-5 font-semibold'}>{label}</span>
      <div className={`flex h-[52px] items-center justify-between rounded-full bg-surface px-1 ${inline ? 'w-[188px] shrink-0' : ''}`}>
        <IconButton icon="minus" label={t('less', { label })} disabled={value <= min} onClick={() => onStep(Math.max(min, value - step))} className="bg-bg! text-link!" />
        <output className="text-center font-bold whitespace-nowrap tabular-nums">{text ?? value}</output>
        <IconButton icon="plus" label={t('more', { label })} disabled={value >= max} onClick={() => onStep(Math.min(max, value + step))} className="bg-bg! text-link!" />
      </div>
    </div>
  )
}
