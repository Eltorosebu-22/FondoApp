import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaCreateExercise, supaCreateFormat, type ExerciseForm } from '@/packages/supabase/services/apiCatalog'
import { supaAdjustProgramDay } from '@/packages/supabase/services/apiPrograms'
import { supaAdjustAssignment } from '@/packages/supabase/services/apiWorkouts'
import { addMarks, clearReview, loadBuilder, markSaved, undoDraft, updateDraft } from '@/packages/store/slices/builder.slice'
import type { AiDraftInterface } from '@/packages/types/AiDraftInterface'
import type { BaseType, BlockInterface, BuilderInterface, DraftInterface, FormatParameters, ItemInterface } from '@/packages/types/WorkoutInterface'
import { clearLocalDraft } from '@/packages/utils/localDraft'
import { unwrap } from '@/packages/utils/result'
import { plain } from '@/packages/utils/text'
import { allItems, isUnresolved, newKey } from '@/packages/utils/workout'
import { useAppDispatch, useAppSelector, useAppStore } from './useAppStore'
import { isValidContent, useDraftSync } from './useDraftSync'
import { useHydrate } from './useHydrate'

export const useBuilderStore = (initial: BuilderInterface, hasPlan: boolean) => {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const t = useTranslations('builder')
  const { attempt, notify, isBusy } = useAppStore()
  const state = useAppSelector((s) => s.builder)
  const builder = useHydrate(initial, loadBuilder)(state.data)
  const { draft } = builder
  const blocks = draft.content.blocks
  // ¿Hay algo que "Listo" todavía no pasa a la rutina?
  const isDirty = state.saved !== null && JSON.stringify(state.saved) !== JSON.stringify(draft)
  const unresolved = allItems(draft.content).filter(isUnresolved)
  const drafts = useDraftSync(builder, hasPlan && !unresolved.length)
  // Lo demás ya quedó guardado, en la base o en este equipo.
  const isRisky = isDirty && (builder.mode !== 'workout' || !hasPlan || unresolved.length > 0)

  useEffect(() => {
    if (!isRisky) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    // Los enlaces del panel no recargan la página: también se pregunta ahí.
    const ask = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest('a[href^="/"]')
      if (link && !window.confirm(t('leave'))) { event.preventDefault(); event.stopPropagation() }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', ask, true)
    return () => { window.removeEventListener('beforeunload', warn); document.removeEventListener('click', ask, true) }
  }, [isRisky, t])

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

  const startCreateFormat = async (name: string, type: BaseType, parameters: FormatParameters): Promise<string | null> => {
    let id: string | null = null
    await attempt('format', async () => {
      id = unwrap(await supaCreateFormat(browserDb(), name, type, parameters))
      router.refresh()
    })
    return id
  }

  // "Listo": pasa el borrador a la rutina. Una copia se guarda directo (ADR-048 y ADR-077).
  const startSave = () => attempt('builder', async () => {
    if (unresolved.length) throw { code: '22023', message: t('ai.unresolved', { count: unresolved.length }) }
    if (!await isValidContent(draft.content)) throw { code: '22023', message: t('invalid') }
    if (builder.mode === 'workout') await drafts.finish()
    else {
      const saved = await (builder.mode === 'program' ? supaAdjustProgramDay : supaAdjustAssignment)(browserDb(), builder.id, builder.token, draft)
      dispatch(markSaved({ id: builder.id, token: String(unwrap<string | number>(saved)), draft }))
    }
    notify(t('saved'))
    router.refresh()
  })
  const startDiscard = () => attempt('discard', async () => { await drafts.discard(); notify(t('draft.discarded')) })
  const startResolve = (choice: 'newer' | 'mine') => attempt(choice, () => drafts.resolve(choice))
  return {
    builder, draft, isDirty, isSaving: isBusy('builder'), isCreating: isBusy('exercise'), ai: state.ai, unresolved, canUndo: state.undo.length > 0,
    change, changeBlock, addBlock, removeBlock, moveBlock, changeItem, removeItem, placeItem, undo: () => { clearLocalDraft(builder.id); dispatch(undoDraft()) }, startSave, startDiscard, startResolve, startCreateFormat,
    sync: state.sync, isStored: drafts.isStored, retry: drafts.retry, isBusy,
    addAiDraft, resolve, nextUnresolved, startCreateExercise, clearReview: (key: string) => { dispatch(clearReview(key)) },
  }
}
