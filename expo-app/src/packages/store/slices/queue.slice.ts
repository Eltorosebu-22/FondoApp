import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { PendingLogInterface } from '@/packages/types/TrainingInterface'

// Entrenamientos terminados que aún no llegan a la base. Solo se quitan al llegar o si la persona lo decide.
export const queueSlice = createSlice({
  name: 'queue',
  initialState: { list: [] as PendingLogInterface[] },
  reducers: {
    add: (state, { payload }: PayloadAction<PendingLogInterface>) => { if (!state.list.some((p) => p.log.id === payload.log.id)) state.list.push(payload) },
    remove: (state, { payload }: PayloadAction<string>) => { state.list = state.list.filter((p) => p.log.id !== payload) },
    sent: (state, { payload }: PayloadAction<string>) => { const found = state.list.find((p) => p.log.id === payload); if (found) found.isSent = true },
    fail: (state, { payload }: PayloadAction<{ id: string; error: string | null }>) => { const found = state.list.find((p) => p.log.id === payload.id); if (found) found.error = payload.error },
  },
})
