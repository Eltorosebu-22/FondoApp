'use client'

import { useTranslations } from 'next-intl'
import { useAiDraftStore } from '@/packages/hooks/useStore/useAiDraftStore'
import type { AiDraftInterface } from '@/packages/types/AiDraftInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Note } from '@/packages/ui/Note'
import { dayMonth } from '@/packages/utils/dates'
import { AiText } from './AiText'

type Props = { open: boolean; weightUnit: 'kg' | 'lb'; onClose: () => void; onDraft: (draft: AiDraftInterface, text: string) => void }

// Agrega bloques a una rutina que ya está abierta.
export const AiDialog = ({ open, weightUnit, onClose, onDraft }: Props) => {
  const t = useTranslations('builder.ai')
  const store = useAiDraftStore(open)
  const { text, setText, usage, left, blocked, isLoading, isDrafting, canDraft, startDraft } = store
  const draft = async () => {
    const answer = await startDraft(weightUnit)
    if (answer) { onDraft(answer, text.trim()); setText('') }
  }
  return (
    <Dialog open={open} onClose={onClose} title={t('title')} note={t('text')} footer={<Button className="w-full" busy={isDrafting} disabled={!canDraft} onClick={draft}>{t(isDrafting ? 'working' : 'action')}</Button>}>
      <AiText store={store} />
      {blocked ? <Note tone="warn">{blocked}</Note> : <p className="text-mute">{usage ? t('left', { left, max: usage.max, date: dayMonth(usage.renews_on) }) : isLoading ? t('loading') : ''}</p>}
    </Dialog>
  )
}
