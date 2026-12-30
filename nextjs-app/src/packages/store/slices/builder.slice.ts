import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { AiDraftInterface } from '@/packages/types/AiDraftInterface'
import type { BuilderInterface, DraftInterface } from '@/packages/types/WorkoutInterface'

const UNDO_LIMIT = 30

export type AiMarks = Pick<AiDraftInterface, 'written' | 'missing' | 'review'> & { text: string } // text: lo que escribió el coach, para comparar
const NO_MARKS: AiMarks = { written: {}, missing: {}, review: {}, text: '' }
// handed: borrador recién hecho para una rutina nueva que todavía no se abre.
interface HandedInterface { id: string; draft: AiDraftInterface; text: string }
// ai: lo que falta revisar de un borrador de la IA. No se guarda con la rutina.
type State = { data: BuilderInterface | null; saved: DraftInterface | null; undo: DraftInterface[]; ai: AiMarks; handed: HandedInterface | null }
// La rutina que se está armando. Nada se guarda hasta tocar "Guardar".
const builderSlice = createSlice({
  name: 'builder',
  initialState: { data: null, saved: null, undo: [], ai: NO_MARKS, handed: null } as State,
  reducers: {
    // Misma versión que ya está abierta: se respeta lo que el coach siguió cambiando mientras se releía.
    loadBuilder: (state, { payload }: PayloadAction<BuilderInterface>): State => {
      if (state.handed?.id === payload.id) {
        const { draft: { content, ...marks }, text } = state.handed
        return { data: { ...payload, draft: { ...payload.draft, content } }, saved: payload.draft, undo: [payload.draft], ai: { ...marks, text }, handed: null }
      }
      return state.data?.id === payload.id && state.data.token === payload.token
        ? { ...state, data: { ...payload, draft: state.data.draft } }
        : { data: payload, saved: payload.draft, undo: [], ai: NO_MARKS, handed: null }
    },
    handDraft: (state, { payload }: PayloadAction<HandedInterface>) => { state.handed = payload },
    updateDraft: (state, { payload }: PayloadAction<Partial<DraftInterface>>) => {
      if (!state.data) return
      state.undo = [...state.undo, state.data.draft].slice(-UNDO_LIMIT)
      state.data.draft = { ...state.data.draft, ...payload }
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
    },
    markSaved: (state, { payload }: PayloadAction<{ token: string; draft: DraftInterface }>) => {
      if (state.data) state.data.token = payload.token
      state.saved = payload.draft
    },
  },
})
export const { loadBuilder, handDraft, updateDraft, addMarks, clearReview, undoDraft, markSaved } = builderSlice.actions
export const builderReducer = builderSlice.reducer
