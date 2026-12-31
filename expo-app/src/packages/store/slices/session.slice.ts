import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { UserInterface } from '@/packages/types/SessionInterface'

// Queda guardada en el teléfono: sin señal, la persona sigue dentro.
export const sessionSlice = createSlice({
  name: 'session',
  initialState: { user: null as UserInterface | null },
  reducers: {
    enter: (state, { payload }: PayloadAction<UserInterface>) => { state.user = payload },
    leave: (state) => { state.user = null },
  },
})
export const { enter, leave } = sessionSlice.actions
