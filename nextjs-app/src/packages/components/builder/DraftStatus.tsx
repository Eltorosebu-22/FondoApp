'use client'

import { useTranslations } from 'next-intl'
import type { SyncState } from '@/packages/store/slices/builder.slice'
import { Icon } from '@/packages/ui/Icon'

type Props = { sync: SyncState; isStored: boolean; isDirty: boolean; onRetry: () => void }
// Junto al título: en qué va el borrador. Solo los problemas se leen en voz alta.
export const DraftStatus = ({ sync, isStored, isDirty, onRetry }: Props) => {
  const t = useTranslations('builder.draft')
  if (sync === 'conflict') return null
  const isBad = sync === 'offline' || sync === 'failed' || sync === 'invalid'
  if (!isBad && !isDirty && isStored) return null
  return (
    <span role={isBad ? 'status' : undefined} className={`inline-flex flex-wrap items-center gap-x-1.5 font-semibold ${isBad ? 'text-warn-ink' : ''}`}>
      {isBad ? <Icon name="alert" size={16} /> : sync !== 'saving' && isStored && <Icon name="check" size={16} className="text-ok-ink" />}
      {t(isBad ? sync : sync === 'saving' || !isStored ? 'saving' : 'stored')}
      {(sync === 'failed' || sync === 'offline') && <button type="button" onClick={onRetry} className="min-h-11 px-1 font-bold underline underline-offset-4">{t('retry')}</button>}
    </span>
  )
}
