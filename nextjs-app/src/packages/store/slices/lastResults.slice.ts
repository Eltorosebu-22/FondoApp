import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { LastTimeInterface } from '@/packages/types/LastResultsInterface'

// "Ver datos de": de quién se ven los datos al armar una rutina. times: hasta 3 por ejercicio, la más nueva primero.
interface State { workoutId: string | null; athleteId: string | null; times: Record<string, LastTimeInterface[]>; maxes: Record<string, number> | null }
const lastResultsSlice = createSlice({
  name: 'lastResults',
  initialState: { workoutId: null, athleteId: null, times: {}, maxes: null } as State,
  reducers: {
    chooseAthlete: (_, { payload }: PayloadAction<{ workoutId: string; athleteId: string | null }>): State => ({ ...payload, times: {}, maxes: null }),
    // Si ya eligió a otra persona, lo que llega tarde no cuenta.
    addTimes: (state, { payload }: PayloadAction<{ athleteId: string; exerciseIds: string[]; times: LastTimeInterface[]; maxes: Record<string, number> | null }>) => {
      if (state.athleteId !== payload.athleteId) return
      for (const id of payload.exerciseIds) state.times[id] = payload.times.filter((x) => x.exerciseId === id)
      if (payload.maxes) state.maxes = payload.maxes
    },
  },
})
export const { chooseAthlete, addTimes } = lastResultsSlice.actions
export const lastResultsReducer = lastResultsSlice.reducer
