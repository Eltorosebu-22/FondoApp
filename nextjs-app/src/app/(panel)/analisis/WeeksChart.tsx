'use client'

import { useTranslations } from 'next-intl'
import type { AnalysisInterface } from '@/packages/types/AnalysisInterface'
import { Card } from '@/packages/ui/Layout'
import { dayMonth } from '@/packages/utils/dates'

const HEIGHT = 220
// Dos barras por semana, hechas y asignadas, con la misma escala. Abajo van los números, para no depender del color.
export const WeeksChart = ({ weeks }: { weeks: AnalysisInterface['weeks'] }) => {
  const t = useTranslations('analysis')
  const top = Math.max(1, ...weeks.map((w) => Math.max(w.assigned, w.completed)))
  const isLong = weeks.length > 4
  const bar = (value: number, color: string) => <span className={`block w-full max-w-11 rounded-t ${color}`} style={{ height: (value / top) * HEIGHT }} />
  return (
    <Card title={t('byWeek')} action={<ul className="flex gap-4 text-[14px]"><li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full bg-link" />{t('legendDone')}</li><li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full bg-rest" />{t('legendAssigned')}</li></ul>}>
      <ul className="flex justify-around gap-1.5 pt-3">
        {weeks.map((w, i) => (
          <li key={w.start} className="group relative min-w-0 flex-1">
            <span aria-hidden="true" className="flex items-end justify-center gap-0.5 border-b border-edge" style={{ height: HEIGHT }}>{bar(w.completed, 'bg-link')}{bar(w.assigned, 'bg-rest')}</span>
            <span aria-hidden="true" className="block pt-1.5 text-center text-[14px] leading-5 font-bold whitespace-nowrap tabular-nums">{isLong ? w.completed : t('of', { done: w.completed, total: w.assigned })}</span>
            <span aria-hidden="true" className="flex h-5 justify-center text-[14px] leading-5 whitespace-nowrap text-mute">{!isLong || i % 3 === 0 ? dayMonth(w.start) : ''}</span>
            <span className="sr-only">{t('weekText', { date: dayMonth(w.start), done: w.completed, total: w.assigned })}</span>
            <span aria-hidden="true" className="pointer-events-none absolute top-2 left-1/2 z-10 hidden -translate-x-1/2 rounded-xl bg-night px-3 py-1.5 text-[14px] leading-5 whitespace-nowrap text-white group-hover:block">{t('weekText', { date: dayMonth(w.start), done: w.completed, total: w.assigned })}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
