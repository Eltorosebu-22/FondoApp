import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

export type Toast = { id: number; text: string; tone: 'info' | 'error' }

const uiSlice = createSlice({
  name: 'ui',
  initialState: { busy: [] as string[], toast: null as Toast | null },
  reducers: {
    startBusy: (state, { payload }: PayloadAction<string>) => { state.busy.push(payload) },
    endBusy: (state, { payload }: PayloadAction<string>) => {
      const at = state.busy.indexOf(payload)
      if (at >= 0) state.busy.splice(at, 1)
    },
    showToast: (state, { payload }: PayloadAction<Omit<Toast, 'id'>>) => { state.toast = { ...payload, id: (state.toast?.id ?? 0) + 1 } },
    hideToast: (state) => { state.toast = null },
  },
})

export const { startBusy, endBusy, showToast, hideToast } = uiSlice.actions
export const uiReducer = uiSlice.reducer
