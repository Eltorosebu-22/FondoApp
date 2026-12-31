import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { ScoreValues, SetValues, TrainingInterface, TrainingMode } from '@/packages/types/TrainingInterface'

type At<T> = T & { at: number }
const initialState = { active: null as TrainingInterface | null, mode: 'sets' as TrainingMode, restUntil: 0 }
export const trainingSlice = createSlice({
  name: 'training',
  initialState,
  reducers: {
    begin: (state, { payload }: PayloadAction<TrainingInterface>) => { state.active = payload; state.restUntil = 0 },
    discard: (state) => { state.active = null; state.restUntil = 0 },
    // Hora en que termina el descanso; 0 = no hay.
    rest: (state, { payload }: PayloadAction<number>) => { state.restUntil = payload },
    feel: (state, { payload }: PayloadAction<{ zone: string; level: number }>) => {
      if (!state.active) return
      const { [payload.zone]: _, ...others } = state.active.felt ?? {}
      state.active.felt = payload.level ? { ...others, [payload.zone]: payload.level } : others
    },
    pickMode: (state, { payload }: PayloadAction<TrainingMode>) => { state.mode = payload },
    goTo: (state, { payload }: PayloadAction<number>) => { if (state.active) state.active.step = payload },
    // `index` igual al largo = serie nueva; menor = corregir una.
    writeSets: (state, { payload }: PayloadAction<At<{ key: string; index: number; sets: SetValues[] }>>) => {
      if (!state.active) return
      const list = (state.active.sets[payload.key] ??= [])
      list.splice(payload.index, payload.sets.length, ...payload.sets)
      state.active.lastAt = payload.at
    },
    dropSet: (state, { payload }: PayloadAction<{ key: string; index: number }>) => {
      const list = state.active?.sets[payload.key]
      if (!state.active || !list) return
      list.splice(payload.index, 1)
      if (!list.length) delete state.active.sets[payload.key]
    },
    writeScore: (state, { payload }: PayloadAction<At<{ key: string; score: ScoreValues }>>) => {
      if (!state.active) return
      state.active.scores[payload.key] = payload.score
      state.active.lastAt = payload.at
    },
    markSeen: (state, { payload }: PayloadAction<At<{ key: string }>>) => {
      if (!state.active) return
      if (!state.active.seen.includes(payload.key)) state.active.seen.push(payload.key)
      state.active.lastAt = payload.at
    },
    toggleSwap: (state, { payload }: PayloadAction<string>) => {
      if (!state.active) return
      const { swapped } = state.active
      state.active.swapped = swapped.includes(payload) ? swapped.filter((k) => k !== payload) : [...swapped, payload]
    },
  },
})
