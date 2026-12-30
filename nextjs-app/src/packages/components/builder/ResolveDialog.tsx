'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { ExerciseForm } from '@/packages/supabase/services/apiCatalog'
import type { MissingInterface } from '@/packages/types/AiDraftInterface'
import type { CatalogInterface, ExerciseInterface } from '@/packages/types/WorkoutInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { ExerciseDialog } from '../ExerciseDialog'

type Props = {
  missing: MissingInterface | undefined; catalog: CatalogInterface; isSaving: boolean
  onClose: () => void; onPick: (exercise: ExerciseInterface) => void; onCreate: (form: ExerciseForm) => Promise<boolean>; onRemove: () => void
}

// Un ejercicio que la IA no encontró: elegir uno parecido, crearlo o quitarlo.
export const ResolveDialog = ({ missing, catalog, isSaving, onClose, onPick, onCreate, onRemove }: Props) => {
  const t = useTranslations('builder.ai')
  const [creating, setCreating] = useState(false)
  const name = missing?.name ?? ''
  const similar = (missing?.similar ?? []).map((id) => catalog.exercises.find((e) => e.id === id && !e.archived)).filter((e) => e !== undefined)
  if (creating) {
    return <ExerciseDialog exercise={null} catalog={catalog} isSaving={isSaving} start={{ name, group: missing?.group, muscles: missing?.muscles }} note={t('suggested')} onClose={() => setCreating(false)} onSave={(_, form) => onCreate(form)} />
  }
  return (
    <Dialog open onClose={onClose} title={t('notFound', { name })} note={t(similar.length ? 'similar' : 'noSimilar')} footer={<Button tone="danger" onClick={onRemove}>{t('remove')}</Button>}>
      <div className="flex flex-col gap-2.5">
        {similar.map((e) => <Button key={e.id} tone="outline" onClick={() => onPick(e)}>{e.name}</Button>)}
        <Button icon="plus" tone={similar.length ? 'quiet' : 'primary'} onClick={() => setCreating(true)}>{t('create')}</Button>
      </div>
    </Dialog>
  )
}
