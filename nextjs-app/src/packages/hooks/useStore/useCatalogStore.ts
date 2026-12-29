import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import {
  supaArchiveExercise, supaArchiveFormat, supaCopyExercise, supaCreateExercise, supaCreateFormat, supaUpdateExercise, supaUseAfondo, supaUseFormat, type ExerciseForm,
} from '@/packages/supabase/services/apiCatalog'
import { catalogSlice } from '@/packages/store/slices/catalog.slice'
import type { BaseType, CatalogInterface, ExerciseInterface, FormatInterface, FormatParameters } from '@/packages/types/WorkoutInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useCatalogStore = (initial: CatalogInterface) => {
  const t = useTranslations('exercises')
  const { data: catalog, save, importAll, isBusy } = useSection(catalogSlice, (s) => s.catalog.data, initial)
  const startSaveExercise = (id: string | null, form: ExerciseForm) => save('exercise', async () => {
    unwrap(id ? await supaUpdateExercise(browserDb(), id, form) : await supaCreateExercise(browserDb(), form))
  }, t('saved', { name: form.name }))
  // Uno por uno con el mismo RPC del formulario. Devuelve los que la base no aceptó.
  const startImportExercises = (forms: ExerciseForm[], onStep: (done: number) => void) => importAll('import', forms, (form) => supaCreateExercise(browserDb(), form), onStep)
  const startCopyExercise = (exercise: ExerciseInterface) => save(exercise.id, async () => { unwrap(await supaCopyExercise(browserDb(), exercise.id)) }, t('copied', { name: exercise.name }))
  const startArchiveExercise = (exercise: ExerciseInterface) => save('exercise', async () => { unwrap(await supaArchiveExercise(browserDb(), exercise.id, !exercise.archived)) }, t(exercise.archived ? 'restored' : 'archived', { name: exercise.name }))
  const startUseAfondo = (use: boolean) => save('library', async () => { unwrap(await supaUseAfondo(browserDb(), use)) }, t(use ? 'libraryOn' : 'libraryOff'))
  const startUseFormat = (format: FormatInterface) => save(format.id, async () => { unwrap(await supaUseFormat(browserDb(), format.id, !format.inUse)) })
  const startCreateFormat = (name: string, type: BaseType, parameters: FormatParameters) => save('format', async () => { unwrap(await supaCreateFormat(browserDb(), name, type, parameters)) }, t('formats.saved', { name }))
  const startArchiveFormat = (format: FormatInterface) => save(format.id, async () => { unwrap(await supaArchiveFormat(browserDb(), format.id)) }, t('formats.removed', { name: format.name }))
  return { catalog, isBusy, startSaveExercise, startImportExercises, startCopyExercise, startArchiveExercise, startUseAfondo, startUseFormat, startCreateFormat, startArchiveFormat }
}
