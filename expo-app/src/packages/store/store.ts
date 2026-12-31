import { combineReducers, configureStore, type UnknownAction } from '@reduxjs/toolkit'
import { useDispatch, useSelector } from 'react-redux'
import { FLUSH, PAUSE, PERSIST, persistReducer, persistStore, PURGE, REGISTER, REHYDRATE } from 'redux-persist'
import { storage } from '../supabase/storage'
import { bookingSlice } from './slices/booking.slice'
import { historySlice } from './slices/history.slice'
import { planSlice } from './slices/plan.slice'
import { queueSlice } from './slices/queue.slice'
import { removalSlice } from './slices/removal.slice'
import { leave, sessionSlice } from './slices/session.slice'
import { trainingSlice } from './slices/training.slice'

const slices = combineReducers({ session: sessionSlice.reducer, plan: planSlice.reducer, history: historySlice.reducer, removal: removalSlice.reducer, booking: bookingSlice.reducer, training: trainingSlice.reducer, queue: queueSlice.reducer })
// Al salir por decisión propia no queda nada de esa persona en el teléfono.
type State = ReturnType<typeof slices>
const reducer = (state: State | undefined, action: UnknownAction): State => {
  if (!leave.match(action) || !state) return slices(state, action)
  return slices(action.payload.keep ? { ...slices(undefined, action), training: state.training, queue: state.queue } : undefined, action)
}

// Si cambia la forma de lo guardado, se sube `version` y se vuelve a leer de la base.
const version = 1
export const store = configureStore({
  reducer: persistReducer<State, UnknownAction>({ key: 'afondo', version, storage, migrate: async (saved) => (saved?._persist.version === version ? saved : undefined) }, reducer),
  middleware: (defaults) => defaults({ serializableCheck: { ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER] }, immutableCheck: false }),
})
export const persistor = persistStore(store)
export type RootState = State
export const useAppDispatch = useDispatch.withTypes<typeof store.dispatch>()
export const useAppSelector = useSelector.withTypes<RootState>()
