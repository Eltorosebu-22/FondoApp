import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaCreateExercise, type ExerciseForm } from '@/packages/supabase/services/apiCatalog'
import { supaAdjustAssignment, supaSaveWorkout } from '@/packages/supabase/services/apiWorkouts'
import { addMarks, clearReview, loadBuilder, markSaved, undoDraft, updateDraft } from '@/packages/store/slices/builder.slice'
import type { AiDraftInterface } from '@/packages/types/AiDraftInterface'
import type { BlockInterface, BuilderInterface, DraftInterface, ItemInterface } from '@/packages/types/WorkoutInterface'
import { unwrap } from '@/packages/utils/result'
import { plain } from '@/packages/utils/text'
import { allItems, isUnresolved, newKey } from '@/packages/utils/workout'
import { useAppDispatch, useAppSelector, useAppStore } from './useAppStore'
import { useHydrate } from './useHydrate'

export const useBuilderStore = (initial: BuilderInterface) => {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const t = useTranslations('builder')
  const { attempt, notify, isBusy } = useAppStore()
  const state = useAppSelector((s) => s.builder)
  const builder = useHydrate(initial, loadBuilder)(state.data)
  const { draft } = builder
  const blocks = draft.content.blocks
  const isDirty = state.saved !== null && JSON.stringify(state.saved) !== JSON.stringify(draft)

  useEffect(() => {
    if (!isDirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    // Los enlaces del panel no recargan la página: también se pregunta ahí.
    const ask = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest('a[href^="/"]')
      if (link && !window.confirm(t('leave'))) { event.preventDefault(); event.stopPropagation() }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', ask, true)
    return () => { window.removeEventListener('beforeunload', warn); document.removeEventListener('click', ask, true) }
  }, [isDirty, t])

  const change = (part: Partial<DraftInterface>) => { dispatch(updateDraft(part)) }
  const setBlocks = (next: BlockInterface[]) => change({ content: { schema: 1, blocks: next } })
  const changeBlock = (key: string, part: Partial<BlockInterface>) => setBlocks(blocks.map((b) => (b.key === key ? { ...b, ...part } : b)))
  const addBlock = (block: Omit<BlockInterface, 'key' | 'items'>) => setBlocks([...blocks, { ...block, key: newKey(), items: [] }])
  const removeBlock = (key: string) => setBlocks(blocks.filter((b) => b.key !== key))
  const moveBlock = (key: string, by: number) => {
    const at = blocks.findIndex((b) => b.key === key)
    const next = [...blocks]
    const [block] = next.splice(at, 1)
    next.splice(at + by, 0, block)
    setBlocks(next)
  }
  const changeItem = (item: ItemInterface) => setBlocks(blocks.map((b) => ({ ...b, items: b.items.map((i) => (i.key === item.key ? item : i)) })))
  const removeItem = (key: string) => setBlocks(blocks.map((b) => ({ ...b, items: b.items.filter((i) => i.key !== key) })))
  // before = llave del ejercicio que queda después; null = al final del bloque. Sirve para agregar y para mover.
  const placeItem = (item: ItemInterface, blockKey: string, before: string | null) => {
    if (item.key === before) return
    setBlocks(blocks.map((b) => {
      const items = b.items.filter((i) => i.key !== item.key)
      if (b.key !== blockKey) return { ...b, items }
      const at = before ? items.findIndex((i) => i.key === before) : -1
      items.splice(at < 0 ? items.length : at, 0, item)
      return { ...b, items }
    }))
  }

  const unresolved = allItems(draft.content).filter(isUnresolved)
  // El borrador va después de lo que ya había: no borra nada y se puede deshacer.
  const addAiDraft = ({ content, ...marks }: AiDraftInterface, text: string) => {
    dispatch(addMarks({ ...marks, text }))
    setBlocks([...blocks, ...content.blocks])
    notify(t(blocks.length + content.blocks.length > 20 ? 'ai.tooMany' : 'ai.ready'))
  }
  // El mismo nombre puede salir varias veces: se resuelve en todas.
  const resolve = (key: string, id: string, group: string) => {
    const name = plain(state.ai.missing[key]?.name ?? '')
    const isSame = (item: ItemInterface) => item.key === key || (isUnresolved(item) && name !== '' && plain(state.ai.missing[item.key]?.name ?? '') === name)
    setBlocks(blocks.map((b) => ({ ...b, items: b.items.map((i) => (isSame(i) ? { ...i, exercise_id: id, type: group === 'cardio' ? 'cardio' as const : 'exercise' as const } : i)) })))
  }
  // El que sigue por resolver, sin contar los que se llaman igual.
  const nextUnresolved = (key: string) => {
    const nameOf = (k: string) => plain(state.ai.missing[k]?.name ?? '') || k
    return unresolved.find((i) => nameOf(i.key) !== nameOf(key))?.key ?? null
  }
  const startCreateExercise = (key: string, form: ExerciseForm) => attempt('exercise', async () => {
    resolve(key, unwrap(await supaCreateExercise(browserDb(), form)), form.group)
    notify(t('ai.created', { name: form.name }))
    router.refresh()
  })

  const startSave = () => attempt('builder', async () => {
    // Se carga al guardar para no hacer más pesado abrir el editor. La base vuelve a revisar.
    if (unresolved.length) throw { code: '22023', message: t('ai.unresolved', { count: unresolved.length }) }
    const { contentSchema } = await import('@/packages/schemas/workoutSchema')
    if (!contentSchema.safeParse(draft.content).success) throw { code: '22023', message: t('invalid') }
    const token = builder.mode === 'workout'
      ? String(unwrap(await supaSaveWorkout(browserDb(), builder.id, Number(builder.token), draft)))
      : unwrap(await supaAdjustAssignment(browserDb(), builder.id, builder.token, draft))
    dispatch(markSaved({ token, draft }))
    notify(t('saved'))
    router.refresh()
  })
  return {
    builder, draft, isDirty, isSaving: isBusy('builder'), isCreating: isBusy('exercise'), ai: state.ai, unresolved, canUndo: state.undo.length > 0,
    change, changeBlock, addBlock, removeBlock, moveBlock, changeItem, removeItem, placeItem, undo: () => { dispatch(undoDraft()) }, startSave,
    addAiDraft, resolve, nextUnresolved, startCreateExercise, clearReview: (key: string) => { dispatch(clearReview(key)) },
  }
}
