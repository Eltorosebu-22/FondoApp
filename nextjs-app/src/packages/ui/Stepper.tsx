'use client'

import { useTranslations } from 'next-intl'
import { IconButton } from './Button'

type Props = { label: string; value: number; text?: string; min?: number; max?: number; step?: number; onStep: (value: number) => void }

export const Stepper = ({ label, value, text, min = 0, max = 100, step = 1, onStep }: Props) => {
  const t = useTranslations('common.stepper')
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <span className="text-[14px] leading-5 font-semibold">{label}</span>
      <div className="flex h-[52px] items-center justify-between rounded-full bg-surface px-1">
        <IconButton icon="left" label={t('less', { label })} disabled={value <= min} onClick={() => onStep(Math.max(min, value - step))} className="hover:bg-bg!" />
        <output className="text-center font-bold tabular-nums">{text ?? value}</output>
        <IconButton icon="right" label={t('more', { label })} disabled={value >= max} onClick={() => onStep(Math.min(max, value + step))} className="hover:bg-bg!" />
      </div>
    </div>
  )
}
