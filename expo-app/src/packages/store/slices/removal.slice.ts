import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { DoneLogInterface } from '@/packages/types/HistoryInterface'

// La rutina que acaba de borrar. Se manda a la base unos segundos después, para que Deshacer la devuelva intacta.
export const removalSlice = createSlice({
  name: 'removal',
  initialState: { log: null as DoneLogInterface | null, at: 0, failed: '' },
  reducers: {
    hold: (_state, { payload }: PayloadAction<{ log: DoneLogInterface; at: number }>) => ({ ...payload, failed: '' }),
    // `failed`: título de la que no se pudo borrar. Si mientras tanto borró otra, esa sigue en espera.
    settle: (state, { payload }: PayloadAction<{ id: string; failed?: string }>) => {
      if (state.log?.id === payload.id) state.log = null
      state.failed = payload.failed ?? ''
    },
  },
})
