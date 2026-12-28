'use client'

import { useTranslations } from 'next-intl'
import type { AnalysisInterface } from '@/packages/types/AnalysisInterface'
import { Card } from '@/packages/ui/Layout'
import { dayMonth } from '@/packages/utils/dates'

const HEIGHT = 200
// Una barra por semana: el fondo es lo asignado y el relleno lo hecho. Misma escala para las dos.
export const WeeksChart = ({ weeks }: { weeks: AnalysisInterface['weeks'] }) => {
  const t = useTranslations('analysis')
  const top = Math.max(1, ...weeks.map((w) => Math.max(w.assigned, w.completed)))
  return (
    <Card title={t('byWeek')} action={<ul className="flex gap-4 text-[14px]"><li className="flex items-center gap-2"><span aria-hidden="true" className="size-3.5 rounded bg-primary" />{t('legendDone')}</li><li className="flex items-center gap-2"><span aria-hidden="true" className="size-3.5 rounded border border-edge bg-surface" />{t('legendAssigned')}</li></ul>}>
      <ul className="flex items-end justify-around gap-1.5 border-b border-edge" style={{ height: HEIGHT + 28 }}>
        {weeks.map((w) => (
          <li key={w.start} className="group relative flex h-full flex-1 flex-col items-center justify-end">
            <span className="pb-1 text-[14px] leading-5 font-semibold tabular-nums">{w.completed}</span>
            <span aria-hidden="true" className="relative flex w-full max-w-10 items-end rounded-t bg-surface" style={{ height: (Math.max(w.assigned, w.completed) / top) * HEIGHT }}><span className="block w-full rounded-t bg-primary" style={{ height: (w.completed / top) * HEIGHT }} /></span>
            <span className="sr-only">{t('weekText', { date: dayMonth(w.start), done: w.completed, total: w.assigned })}</span>
            <span aria-hidden="true" className="pointer-events-none absolute top-2 z-10 hidden rounded-xl bg-night px-3 py-1.5 text-[14px] leading-5 whitespace-nowrap text-white group-hover:block">{t('weekText', { date: dayMonth(w.start), done: w.completed, total: w.assigned })}</span>
          </li>
        ))}
      </ul>
      <div aria-hidden="true" className="flex justify-around gap-1.5 pt-1.5 text-center text-[14px] leading-5 text-mute">{weeks.map((w, i) => <span key={w.start} className="flex-1">{weeks.length <= 4 || i % 2 === 0 ? dayMonth(w.start) : ''}</span>)}</div>
    </Card>
  )
}
