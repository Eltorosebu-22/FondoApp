import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { UserInterface } from '@/packages/types/SessionInterface'

// Queda guardada en el teléfono: sin señal, la persona sigue dentro.
export const sessionSlice = createSlice({
  name: 'session',
  initialState: { user: null as UserInterface | null },
  reducers: {
    enter: (state, { payload }: PayloadAction<UserInterface>) => { state.user = payload },
    // `keep`: la sesión venció sola. Lo que falta por enviar se queda, para cuando vuelva a entrar.
    leave: (state, _action: PayloadAction<{ keep: boolean }>) => { state.user = null },
  },
})
export const { enter, leave } = sessionSlice.actions
