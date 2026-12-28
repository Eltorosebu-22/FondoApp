import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { SessionInterface } from '@/packages/types/SessionInterface'

const sessionSlice = createSlice({
  name: 'session',
  initialState: { user: null as SessionInterface | null },
  reducers: {
    loadSession: (state, { payload }: PayloadAction<SessionInterface>) => { state.user = payload },
    updateSession: (state, { payload }: PayloadAction<Partial<SessionInterface>>) => { if (state.user) Object.assign(state.user, payload) },
    clearSession: (state) => { state.user = null },
  },
})

export const { loadSession, updateSession, clearSession } = sessionSlice.actions
export const sessionReducer = sessionSlice.reducer
