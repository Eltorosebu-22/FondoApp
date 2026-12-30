import { useTranslations } from 'next-intl'
import { Button } from '@/packages/ui/Button'
import { Note } from '@/packages/ui/Note'

export const UndoNote = ({ last, isSaving, onUndo }: { last: { text: string } | null; isSaving: boolean; onUndo: () => void }) => {
  const t = useTranslations('enrollments')
  return last && <Note tone="ok" live><div className="flex flex-wrap items-center gap-3"><span>{last.text}</span><Button small tone="outline" icon="undo" busy={isSaving} onClick={onUndo}>{t('undo')}</Button></div></Note>
}
