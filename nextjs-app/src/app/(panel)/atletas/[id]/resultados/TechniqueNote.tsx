import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { useTechniqueStore } from '@/packages/hooks/useStore/useTechniqueStore'
import { Button } from '@/packages/ui/Button'
import { TextArea } from '@/packages/ui/Field'
import { relativeDay } from '@/packages/utils/dates'

const MAX = 500
type Props = { exerciseId: string; exercise: string; name: string; today: string; canEdit: boolean; store: ReturnType<typeof useTechniqueStore> }

// Qué corregir en este ejercicio. El atleta lo ve cada vez que le toca, en cualquier rutina.
export const TechniqueNote = ({ exerciseId, exercise, name, today, canEdit, store }: Props) => {
  const t = useTranslations('athlete.technique')
  const common = useTranslations('common')
  const [draft, setDraft] = useState<{ id: string; body: string } | null>(null)
  const mine = store.notes.filter((n) => n.exerciseId === exerciseId)
  const current = mine.find((n) => n.isCurrent)
  const past = mine.filter((n) => !n.isCurrent)
  const body = draft?.body.trim() ?? ''
  if (!mine.length && !canEdit) return null
  return (
    <div className="pt-2 sm:col-span-3">
      {current && !draft && <div className="rounded-[20px] bg-soft px-4 py-3"><strong className="text-[14px] leading-5">{t('yours')}</strong><p className="break-words whitespace-pre-line">{current.body}</p></div>}
      {draft ? (
        <form className="flex flex-col gap-3 rounded-[20px] bg-soft p-4" onSubmit={async (e) => {
          e.preventDefault()
          if (body && body !== current?.body && !store.isBusy('note') && await store.startSave(draft.id, exerciseId, body)) setDraft(null)
        }}>
          <TextArea autoFocus label={t('label', { exercise })} hint={t('who', { name })} placeholder={t('example')} maxLength={MAX} rows={3} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          <div className="flex flex-wrap gap-2.5"><Button small type="submit" busy={store.isBusy('note')} disabled={!body || body === current?.body}>{t('save')}</Button><Button small tone="quiet" onClick={() => setDraft(null)}>{common('cancel')}</Button></div>
        </form>
      ) : canEdit && (
        <div className="-ml-3 flex flex-wrap">
          <Button small tone="text" aria-label={t(current ? 'editOf' : 'addOf', { exercise })} onClick={() => setDraft({ id: crypto.randomUUID(), body: current?.body ?? '' })}>{t(current ? 'edit' : 'add')}</Button>
          {current && <Button small tone="text" aria-label={t('removeOf', { exercise })} busy={store.isBusy(current.id)} onClick={() => store.startRemove(current.id)}>{t('remove')}</Button>}
        </div>
      )}
      {past.length > 0 && (
        <details className="text-[14px] leading-5"><summary className="flex min-h-11 w-fit cursor-pointer items-center font-semibold text-link">{t('past', { count: past.length })}</summary>
          <ul>{past.map((n) => <li key={n.id} className="border-t border-surface py-2"><span className="text-mute">{relativeDay(n.day, today)}: </span><span className="break-words whitespace-pre-line">{n.body}</span></li>)}</ul>
        </details>
      )}
    </div>
  )
}
