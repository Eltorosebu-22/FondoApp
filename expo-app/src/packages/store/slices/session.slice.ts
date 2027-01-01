import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { UserInterface } from '@/packages/types/SessionInterface'

// Queda guardada en el teléfono: sin señal, la persona sigue dentro.
export const sessionSlice = createSlice({
  name: 'session',
  // `closesAt`: cerró su cuenta y ese día se borra. Mientras, solo puede recuperarla o salir.
  initialState: { user: null as UserInterface | null, closesAt: null as string | null },
  reducers: {
    enter: (state, { payload }: PayloadAction<UserInterface>) => { state.user = payload; state.closesAt = null },
    closing: (state, { payload }: PayloadAction<string | null>) => { state.closesAt = payload },
    // `keep`: la sesión venció sola. Lo que falta por enviar se queda, para cuando vuelva a entrar.
    leave: (state, _action: PayloadAction<{ keep: boolean }>) => { state.user = null; state.closesAt = null },
  },
})
export const { closing, enter, leave } = sessionSlice.actions
