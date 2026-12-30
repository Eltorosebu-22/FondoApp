import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { ProgramChange, ProgramDayInterface, ProgramInterface, TemplateInterface } from '@/packages/types/ProgramInterface'
import { applyChange, reverseChange } from '@/packages/utils/program'

const UNDO_LIMIT = 30
interface Send { id: string; changes: ProgramChange[] }
// El programa que se está armando: cambia al instante y se guarda solo (ADR-077).
// pending: lo que falta mandar, en orden. offline: se vuelve a intentar.
interface State { data: ProgramInterface | null; pending: Send[]; undo: ProgramChange[][]; gone: ProgramDayInterface[]; isOffline: boolean }
const fresh = (data: ProgramInterface | null): State => ({ data, pending: [], undo: [], gone: [], isOffline: false })

const programSlice = createSlice({
  name: 'program',
  initialState: fresh(null),
  reducers: {
    loadProgram: (state, { payload }: PayloadAction<ProgramInterface>): State => {
      if (state.data?.id !== payload.id) return fresh(payload)
      // El navegador puede traer una página anterior a lo que ya se guardó.
      if (state.pending.length || payload.version < state.data.version) return state
      return { ...state, data: payload, undo: payload.version === state.data.version ? state.undo : [] }
    },
    // Cambió en otro equipo o la base no lo aceptó: se muestra lo que de verdad hay.
    resetProgram: (_, { payload }: PayloadAction<ProgramInterface>): State => fresh(payload),
    changeProgram: (state, { payload: { id, changes, templates, isUndo } }: PayloadAction<{ id: string; changes: ProgramChange[]; templates: TemplateInterface[]; isUndo?: boolean }>) => {
      if (!state.data) return
      let now = state.data as ProgramInterface
      const back: ProgramChange[] = []
      for (const change of changes) {
        back.unshift(...reverseChange(now, change))
        const next = applyChange(now, change, templates, state.gone)
        state.gone.push(...now.days.filter((d) => !next.days.some((x) => x.id === d.id)))
        now = next
      }
      state.data = now
      state.pending.push({ id, changes })
      if (isUndo) state.undo.pop()
      else state.undo = [...state.undo, back].slice(-UNDO_LIMIT)
    },
    markSent: (state, { payload }: PayloadAction<{ programId: string; id: string; version: number }>) => {
      if (state.data?.id !== payload.programId) return
      state.pending = state.pending.filter((p) => p.id !== payload.id)
      state.data.version = payload.version
      state.isOffline = false
    },
    setOffline: (state) => { state.isOffline = true },
  },
})
export const { loadProgram, resetProgram, changeProgram, markSent, setOffline } = programSlice.actions
export const programReducer = programSlice.reducer
