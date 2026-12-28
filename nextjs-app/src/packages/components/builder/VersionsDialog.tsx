'use client'

import { useTranslations } from 'next-intl'
import type { DraftInterface, VersionInterface } from '@/packages/types/WorkoutInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { dayOf, shortDay, timeOf } from '@/packages/utils/dates'
import { allItems } from '@/packages/utils/workout'

type Props = { open: boolean; versions: VersionInterface[]; timezone: string; onClose: () => void; onPick: (draft: DraftInterface) => void }
export const VersionsDialog = ({ open, versions, timezone, onClose, onPick }: Props) => {
  const t = useTranslations('builder')
  return (
    <Dialog open={open} onClose={onClose} title={t('versions.title')} note={t('versions.text')}>
      <ul>
        {versions.map((v) => (
          <li key={v.version} className="flex flex-wrap items-center gap-3 border-t border-surface py-3">
            <div className="min-w-0 flex-1 basis-48"><strong>{t('versions.until', { date: shortDay(dayOf(v.replacedAt, timezone)), time: timeOf(v.replacedAt, timezone) })}</strong><p className="text-mute">{v.draft.title}, {t('count', { blocks: v.draft.content.blocks.length, items: allItems(v.draft.content).length })}</p></div>
            <Button small tone="outline" onClick={() => onPick(v.draft)}>{t('versions.pick')}</Button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
