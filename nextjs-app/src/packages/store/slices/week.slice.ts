import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { WeekInterface } from '@/packages/types/WeekInterface'

// «Ver semana» en la lista de Atletas: de quién es el panel abierto y qué semana muestra.
interface State { athlete: { id: string; name: string } | null; from: string; week: WeekInterface | null; isFailed: boolean }
const initialState: State = { athlete: null, from: '', week: null, isFailed: false }
const weekSlice = createSlice({
  name: 'week',
  initialState,
  reducers: {
    askWeek: (_, { payload }: PayloadAction<{ athlete: { id: string; name: string }; from: string }>): State => ({ ...payload, week: null, isFailed: false }),
    // Si ya cambió de atleta o de semana, lo que llega tarde no cuenta.
    showWeek: (state, { payload }: PayloadAction<{ athleteId: string; from: string; week: WeekInterface | null }>) => {
      if (state.athlete?.id !== payload.athleteId || state.from !== payload.from) return
      state.week = payload.week
      state.isFailed = payload.week === null
    },
    closeWeek: () => initialState,
  },
})
export const { askWeek, showWeek, closeWeek } = weekSlice.actions
export const weekReducer = weekSlice.reducer
