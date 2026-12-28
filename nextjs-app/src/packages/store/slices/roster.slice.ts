import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { InviteCodeInterface, RosterInterface } from '@/packages/types/RosterInterface'

const rosterSlice = createSlice({
  name: 'roster',
  initialState: { data: null as RosterInterface | null },
  reducers: {
    loadRoster: (state, { payload }: PayloadAction<RosterInterface>) => { state.data = payload },
    addCode: (state, { payload }: PayloadAction<InviteCodeInterface>) => { state.data?.codes.unshift(payload) },
    deleteCode: (state, { payload }: PayloadAction<string>) => { if (state.data) state.data.codes = state.data.codes.filter((c) => c.id !== payload) },
    deleteRequest: (state, { payload }: PayloadAction<string>) => { if (state.data) state.data.requests = state.data.requests.filter((r) => r.id !== payload) },
  },
})

export const { loadRoster, addCode, deleteCode, deleteRequest } = rosterSlice.actions
export const rosterReducer = rosterSlice.reducer
