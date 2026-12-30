import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { AiDraftInterface } from '@/packages/types/AiDraftInterface'
import type { BuilderInterface, DraftInterface } from '@/packages/types/WorkoutInterface'
import { isSameDraft } from '@/packages/utils/localDraft'

const UNDO_LIMIT = 30

export type AiMarks = Pick<AiDraftInterface, 'written' | 'missing' | 'review'> & { text: string } // text: lo que escribió el coach, para comparar
const NO_MARKS: AiMarks = { written: {}, missing: {}, review: {}, text: '' }
// handed: borrador recién hecho para una rutina nueva que todavía no se abre.
interface HandedInterface { id: string; draft: AiDraftInterface; text: string }
// Cómo va el borrador que se guarda solo. conflict: hay cambios más nuevos en otro equipo.
export type SyncState = 'idle' | 'saving' | 'offline' | 'failed' | 'invalid' | 'conflict'
// saved: la rutina de verdad. stored: el último borrador que ya está en la base. seen: claves viejas de este equipo.
// ai: lo que falta revisar de un borrador de la IA. No se guarda con la rutina.
type State = { data: BuilderInterface | null; saved: DraftInterface | null; stored: DraftInterface | null; seen: (string | null)[]; sync: SyncState; undo: DraftInterface[]; ai: AiMarks; handed: HandedInterface | null }

const fresh = (data: BuilderInterface, seen: State['seen'] = []): State => ({ data, saved: data.saved, stored: data.draft, seen, sync: 'idle', undo: [], ai: NO_MARKS, handed: null })

// La rutina que se está armando. El borrador se guarda solo; la rutina cambia hasta tocar "Listo" (ADR-075).
const builderSlice = createSlice({
  name: 'builder',
  initialState: { data: null, saved: null, stored: null, seen: [], sync: 'idle', undo: [], ai: NO_MARKS, handed: null } as State,
  reducers: {
    loadBuilder: (state, { payload }: PayloadAction<BuilderInterface>): State => {
      if (state.handed?.id === payload.id) {
        const { draft: { content, ...marks }, text } = state.handed
        return { ...fresh({ ...payload, draft: { ...payload.draft, content } }), stored: payload.draft, undo: [payload.draft], ai: { ...marks, text } }
      }
      const now = state.data
      if (now?.id !== payload.id) return fresh(payload)
      const isSame = now.token === payload.token && now.draftToken === payload.draftToken
      // Se respeta lo que el coach siguió cambiando mientras se releía.
      if (isSame) return { ...state, data: { ...payload, draft: now.draft } }
      if (payload.mode === 'assignment') return fresh(payload)
      // El navegador conserva la página unos minutos: puede traer algo anterior a lo que este equipo ya guardó.
      const isOld = Number(payload.token) < Number(now.token) || (now.token === payload.token && state.seen.includes(payload.draftToken))
      if (isOld) return state
      return isSameDraft(now.draft, state.stored) ? fresh(payload) : { ...state, sync: 'conflict' }
    },
    // "Abrir los nuevos"
    openNewer: (state, { payload }: PayloadAction<BuilderInterface>): State => fresh(payload, [...state.seen, state.data?.draftToken ?? null]),
    // "Quedarme con los míos": se guarda encima de lo nuevo, a propósito.
    keepMine: (state, { payload }: PayloadAction<BuilderInterface>) => {
      if (!state.data) return
      state.seen.push(state.data.draftToken)
      state.data = { ...payload, draft: state.data.draft }
      state.saved = payload.saved
      state.stored = payload.draft
      state.sync = 'idle'
    },
    handDraft: (state, { payload }: PayloadAction<HandedInterface>) => { state.handed = payload },
    updateDraft: (state, { payload }: PayloadAction<Partial<DraftInterface>>) => {
      if (!state.data) return
      state.undo = [...state.undo, state.data.draft].slice(-UNDO_LIMIT)
      state.data.draft = { ...state.data.draft, ...payload }
      if (state.sync === 'failed' || state.sync === 'invalid') state.sync = 'idle'
    },
    addMarks: (state, { payload }: PayloadAction<AiMarks>) => {
      Object.assign(state.ai.written, payload.written)
      Object.assign(state.ai.missing, payload.missing)
      Object.assign(state.ai.review, payload.review)
      state.ai.text = payload.text
    },
    clearReview: (state, { payload }: PayloadAction<string>) => { delete state.ai.review[payload] },
    undoDraft: (state) => {
      const last = state.undo.pop()
      if (state.data && last) state.data.draft = last
      if (state.sync === 'failed' || state.sync === 'invalid') state.sync = 'idle'
    },
    setSync: (state, { payload }: PayloadAction<{ id: string; sync: SyncState }>) => { if (state.data?.id === payload.id) state.sync = payload.sync },
    markStored: (state, { payload }: PayloadAction<{ id: string; draftToken: string | null; draft: DraftInterface }>) => {
      if (state.data?.id !== payload.id) return
      state.seen.push(state.data.draftToken)
      state.data.draftToken = payload.draftToken
      state.data.draftAt = null
      state.stored = payload.draft
      state.sync = 'idle'
    },
    markSaved: (state, { payload }: PayloadAction<{ id: string; token: string; draft: DraftInterface }>) => {
      if (state.data?.id !== payload.id) return
      Object.assign(state.data, { token: payload.token, draftToken: null, draftAt: null })
      state.saved = payload.draft
      state.stored = payload.draft
      state.seen = []
      state.sync = 'idle'
    },
  },
})
export const { loadBuilder, openNewer, keepMine, handDraft, updateDraft, addMarks, clearReview, undoDraft, setSync, markStored, markSaved } = builderSlice.actions
export const builderReducer = builderSlice.reducer
