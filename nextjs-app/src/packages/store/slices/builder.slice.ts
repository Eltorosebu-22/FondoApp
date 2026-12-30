import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { AiDraftInterface } from '@/packages/types/AiDraftInterface'
import type { BuilderInterface, DraftInterface } from '@/packages/types/WorkoutInterface'

const UNDO_LIMIT = 30

export type AiMarks = Pick<AiDraftInterface, 'written' | 'missing' | 'review'>
const NO_MARKS: AiMarks = { written: {}, missing: {}, review: {} }
// ai: lo que falta revisar de un borrador de la IA. No se guarda con la rutina.
type State = { data: BuilderInterface | null; saved: DraftInterface | null; undo: DraftInterface[]; ai: AiMarks }
// La rutina que se está armando. Nada se guarda hasta tocar "Guardar".
const builderSlice = createSlice({
  name: 'builder',
  initialState: { data: null, saved: null, undo: [], ai: NO_MARKS } as State,
  reducers: {
    // Misma versión que ya está abierta: se respeta lo que el coach siguió cambiando mientras se releía.
    loadBuilder: (state, { payload }: PayloadAction<BuilderInterface>): State =>
      state.data?.id === payload.id && state.data.token === payload.token
        ? { ...state, data: { ...payload, draft: state.data.draft } }
        : { data: payload, saved: payload.draft, undo: [], ai: NO_MARKS },
    updateDraft: (state, { payload }: PayloadAction<Partial<DraftInterface>>) => {
      if (!state.data) return
      state.undo = [...state.undo, state.data.draft].slice(-UNDO_LIMIT)
      state.data.draft = { ...state.data.draft, ...payload }
    },
    addMarks: (state, { payload }: PayloadAction<AiMarks>) => {
      Object.assign(state.ai.written, payload.written)
      Object.assign(state.ai.missing, payload.missing)
      Object.assign(state.ai.review, payload.review)
    },
    clearReview: (state, { payload }: PayloadAction<string>) => { delete state.ai.review[payload] },
    undoDraft: (state) => {
      const last = state.undo.pop()
      if (state.data && last) state.data.draft = last
    },
    markSaved: (state, { payload }: PayloadAction<{ token: string; draft: DraftInterface }>) => {
      if (state.data) state.data.token = payload.token
      state.saved = payload.draft
    },
  },
})
export const { loadBuilder, updateDraft, addMarks, clearReview, undoDraft, markSaved } = builderSlice.actions
export const builderReducer = builderSlice.reducer
