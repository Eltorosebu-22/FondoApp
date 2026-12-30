'use client'

import { useTranslations } from 'next-intl'
import type { useWeekStore } from '@/packages/hooks/useStore/useWeekStore'
import { WeekList } from '@/packages/components/week/WeekList'
import { Button, ButtonLink, IconButton } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { PageSkeleton } from '@/packages/ui/Layout'
import { addDays, dayMonth } from '@/packages/utils/dates'

export const WeekPanel = ({ store, today }: { store: ReturnType<typeof useWeekStore>; today: string }) => {
  const t = useTranslations('week')
  const error = useTranslations('common.error')
  const { athlete, from, week, isFailed, weight, startMove, startNow, close } = store
  if (!athlete) return null
  const isNow = from <= today && today <= addDays(from, 6)
  return (
    <Dialog open side onClose={close} title={athlete.name} note={t('hint')} footer={<ButtonLink tone="outline" href={`/atletas/${athlete.id}/entrenamientos?ver=semana&desde=${from}`} onClick={close}>{t('profile')}</ButtonLink>}>
      <div className="flex items-center gap-2">
        <IconButton icon="left" label={t('before')} onClick={() => startMove(-7)} />
        <h3 aria-live="polite" className="flex-1 text-center">{t('of', { from: dayMonth(from), to: dayMonth(addDays(from, 6)) })}</h3>
        <IconButton icon="right" label={t('after')} onClick={() => startMove(7)} />
      </div>
      {!isNow && <Button small tone="text" className="self-center" onClick={startNow}>{t('now')}</Button>}
      {week ? <WeekList week={week} weight={weight} /> : isFailed
        ? <div className="flex flex-col items-center gap-3 py-8 text-center"><p>{error('section')}</p><Button onClick={() => startMove(0)}>{error('retry')}</Button></div>
        : <PageSkeleton rows={7} />}
    </Dialog>
  )
}
