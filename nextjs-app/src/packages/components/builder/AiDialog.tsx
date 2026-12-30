'use client'

import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect } from 'react'
import { useAiDraftStore } from '@/packages/hooks/useStore/useAiDraftStore'
import type { AiDraftInterface } from '@/packages/types/AiDraftInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { TextArea } from '@/packages/ui/Field'
import { Note } from '@/packages/ui/Note'
import { dayMonth } from '@/packages/utils/dates'

type Props = { open: boolean; weightUnit: 'kg' | 'lb'; onClose: () => void; onDraft: (draft: AiDraftInterface) => void }

export const AiDialog = ({ open, weightUnit, onClose, onDraft }: Props) => {
  const t = useTranslations('builder.ai')
  const { text, setText, usage, problem, isLoading, isDrafting, startReadUsage, startDraft } = useAiDraftStore()
  useEffect(() => { if (open) void startReadUsage() }, [open, startReadUsage])
  const left = usage ? Math.max(usage.max - usage.used, 0) : 0
  const length = [...text.trim()].length
  const isTooLong = usage !== null && length > usage.max_input_chars
  const blocked = !usage ? '' : usage.max === 0 ? t('noPlan') : !usage.is_available ? t('problems.unavailable') : left === 0 ? t('noneLeft', { max: usage.max, date: dayMonth(usage.renews_on) }) : ''
  const draft = async () => {
    const answer = await startDraft(weightUnit)
    if (answer) onDraft(answer)
    else void startReadUsage()
  }
  return (
    <Dialog open={open} onClose={onClose} title={t('title')} note={t('text')} footer={<Button className="w-full" busy={isDrafting} disabled={!length || isTooLong || !usage || Boolean(blocked)} onClick={draft}>{t(isDrafting ? 'working' : 'action')}</Button>}>
      <TextArea label={t('label')} rows={9} value={text} disabled={isDrafting} onChange={(e) => setText(e.target.value)}
        hint={usage ? t('count', { count: length, max: usage.max_input_chars }) : undefined} error={isTooLong ? t('tooLong', { max: usage.max_input_chars }) : ''} />
      <details className="rounded-field bg-surface px-4">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{t('exampleTitle')}</summary>
        <p className="pb-4 whitespace-pre-line text-mute">{t('example')}</p>
      </details>
      <div aria-live="polite" className="flex flex-col gap-3">
        {isDrafting && <p className="text-mute">{t('wait')}</p>}
        {problem && <Note tone="err">{problem} {t('kept')}</Note>}
        {blocked ? <Note tone="warn">{blocked}</Note> : <p className="text-mute">{usage ? t('left', { left, max: usage.max, date: dayMonth(usage.renews_on) }) : isLoading ? t('loading') : ''}</p>}
      </div>
      <p className="text-[14px] leading-5 text-mute">{t.rich('privacy', { link: (chunks) => <Link href="/privacidad" target="_blank" className="font-semibold text-link underline underline-offset-4">{chunks}</Link> })}</p>
    </Dialog>
  )
}
