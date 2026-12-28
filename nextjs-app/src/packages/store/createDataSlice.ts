import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

// Slice de una pantalla: guarda lo último que leyó el servidor. Tras cada cambio se vuelve a leer.
export const createDataSlice = <T extends object>(name: string) =>
  createSlice({
    name,
    initialState: { data: null as T | null },
    reducers: {
      load: (_state, { payload }: PayloadAction<T>) => ({ data: payload }),
      patch: (state, { payload }: PayloadAction<Partial<T>>) => ({ data: state.data && ({ ...state.data, ...payload } as T) }),
    },
  })
