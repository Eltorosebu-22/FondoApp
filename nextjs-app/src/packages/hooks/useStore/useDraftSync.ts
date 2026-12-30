import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaDiscardDraft, supaFinishDraft, supaReadWorkout, supaSaveDraft } from '@/packages/supabase/services/apiWorkouts'
import { keepMine, markSaved, markStored, openNewer, setSync, updateDraft, type SyncState } from '@/packages/store/slices/builder.slice'
import type { BuilderInterface, DraftInterface } from '@/packages/types/WorkoutInterface'
import { readClaims } from '@/packages/utils/claims'
import { describeError } from '@/packages/utils/errors'
import { clearLocalDraft, isSameDraft, readLocalDraft, writeLocalDraft } from '@/packages/utils/localDraft'
import { unwrap } from '@/packages/utils/result'
import { useAppSelector, useAppStore, useReduxStore } from './useAppStore'

const WAIT = 1_500 // Después del último cambio
const RETRY = 15_000 // Sin señal
// Un guardado a la vez y en orden: cada uno necesita la clave que dejó el anterior.
let queue: Promise<unknown> = Promise.resolve()
const inOrder = <T,>(action: () => Promise<T>): Promise<T> => {
  const next = queue.then(action)
  queue = next.catch(() => {})
  return next
}
const isSame = (a: DraftInterface | null, b: DraftInterface | null) => a === b || JSON.stringify(a) === JSON.stringify(b)

// Se carga aparte para no hacer más pesado abrir el editor. Si no llega por falta de señal, la base revisa.
export const isValidContent = async (content: DraftInterface['content']) => {
  const loaded = await import('@/packages/schemas/workoutSchema').catch(() => null)
  return !loaded || loaded.contentSchema.safeParse(content).success
}

// Guarda solo el borrador de una rutina. La copia de un atleta no pasa por aquí (ADR-075).
export const useDraftSync = (builder: BuilderInterface, canStore: boolean) => {
  const { getState, dispatch } = useReduxStore()
  const router = useRouter()
  const t = useTranslations('builder')
  const { notify } = useAppStore()
  const { id, draft, draftAt } = builder
  const isOn = builder.mode === 'workout'
  const { stored, sync, data } = useAppSelector((s) => s.builder)
  const isStored = data?.id !== id || isSame(draft, stored)
  const isMoved = useRef(false)

  const store = useCallback(async () => {
    const { data: now, stored: last, saved, sync: before } = getState().builder
    if (now?.id !== id || before === 'conflict') return
    const { draft: mine } = now
    if (isSame(mine, last)) { clearLocalDraft(id); return }
    const to = (state: SyncState) => dispatch(setSync({ id, sync: state }))
    if (!await isValidContent(mine.content)) { to('invalid'); return }
    to('saving')
    try {
      let token: string | null = null
      // Si volvió a como está la rutina, no queda nada pendiente.
      if (!isSame(mine, saved)) token = unwrap(await supaSaveDraft(browserDb(), id, Number(now.token), now.draftToken, mine))
      else if (now.draftToken) unwrap(await supaDiscardDraft(browserDb(), id, now.draftToken))
      isMoved.current = true
      dispatch(markStored({ id, draftToken: token, draft: mine }))
      if (isSame(getState().builder.data?.draft ?? null, mine)) clearLocalDraft(id)
    } catch (error) {
      const found = describeError(error)
      to('key' in found && found.key === 'network' ? 'offline' : (error as { code?: string }).code === 'PT409' ? 'conflict' : 'failed')
    }
  }, [dispatch, getState, id])

  // Al abrir: lo que se quedó en este equipo, o el borrador que ya estaba en la base.
  useEffect(() => {
    if (!isOn) return
    const { data: now, stored: last, saved } = getState().builder
    if (now?.id !== id || !isSame(now.draft, last)) return
    const local = readLocalDraft(id)
    if (local && !isSameDraft(local.draft, now.draft)) {
      dispatch(updateDraft(local.draft))
      if (local.token !== now.token || local.draftToken !== now.draftToken) dispatch(setSync({ id, sync: 'conflict' }))
      else notify(t('draft.restored'))
      return
    }
    clearLocalDraft(id)
    if (draftAt && !isSame(now.draft, saved)) notify(t('draft.restored'))
  }, [dispatch, draftAt, getState, id, isOn, notify, t])

  useEffect(() => {
    if (!isOn || !canStore || isStored) return
    const now = getState().builder.data
    if (now?.id !== id) return
    writeLocalDraft(id, { token: now.token, draftToken: now.draftToken, draft })
    if (sync !== 'idle' && sync !== 'offline') return
    const timer = setTimeout(() => void inOrder(store), sync === 'offline' ? RETRY : WAIT)
    const onLine = () => void inOrder(store)
    window.addEventListener('online', onLine)
    return () => { clearTimeout(timer); window.removeEventListener('online', onLine) }
  }, [canStore, draft, getState, id, isOn, isStored, store, sync])

  // Al salir se guarda lo último y se olvida la página que el navegador conservaba, para no volver a una vieja.
  const canLeave = useRef(canStore)
  useEffect(() => { canLeave.current = canStore }, [canStore])
  useEffect(() => {
    if (!isOn) return
    return () => {
      void inOrder(async () => { if (canLeave.current) await store() }).then(() => {
        if (!isMoved.current) return
        isMoved.current = false
        router.refresh()
      })
    }
  }, [isOn, router, store])

  // Espera a que termine lo que se esté guardando y manda lo último antes de seguir.
  const flush = async () => {
    dispatch(setSync({ id, sync: getState().builder.sync === 'conflict' ? 'conflict' : 'idle' }))
    await store()
    const { sync: after } = getState().builder
    if (after === 'conflict') throw { code: 'PT409', message: '' }
    if (after === 'offline') throw { code: 'network', message: '' }
    if (after !== 'idle') throw { code: '', message: '' }
    return getState().builder.data!
  }
  const finish = () => inOrder(async () => {
    const now = await flush()
    if (!now.draftToken) return
    const done = await supaFinishDraft(browserDb(), id, now.draftToken)
    if (done.error?.code === 'PT409') dispatch(setSync({ id, sync: 'conflict' }))
    dispatch(markSaved({ id, token: String(unwrap(done)), draft: now.draft }))
    clearLocalDraft(id)
  })
  const discard = () => inOrder(async () => {
    const { data: now, saved } = getState().builder
    if (!now || !saved) return
    if (now.draftToken) unwrap(await supaDiscardDraft(browserDb(), id, now.draftToken))
    dispatch(updateDraft(saved)) // Se puede deshacer.
    dispatch(markStored({ id, draftToken: null, draft: saved }))
    clearLocalDraft(id)
  })
  const resolve = (choice: 'newer' | 'mine') => inOrder(async () => {
    const db = browserDb()
    const claims = readClaims((await db.auth.getSession()).data.session?.access_token)
    const newer = claims?.tenantId ? unwrap(await supaReadWorkout(db, claims.tenantId, id)) : null
    if (!newer) throw { code: 'P0002', message: t('missing') }
    clearLocalDraft(id)
    dispatch(choice === 'newer' ? openNewer(newer) : keepMine(newer))
    if (choice === 'mine') await store()
  })
  const retry = () => { dispatch(setSync({ id, sync: 'idle' })); void inOrder(store) }
  return { isStored, finish, discard, resolve, retry }
}
