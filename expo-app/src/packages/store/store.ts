import { combineReducers, configureStore, type UnknownAction } from '@reduxjs/toolkit'
import { useDispatch, useSelector } from 'react-redux'
import { FLUSH, PAUSE, PERSIST, persistReducer, persistStore, PURGE, REGISTER, REHYDRATE } from 'redux-persist'
import { storage } from '../supabase/storage'
import { planSlice } from './slices/plan.slice'
import { leave, sessionSlice } from './slices/session.slice'

const slices = combineReducers({ session: sessionSlice.reducer, plan: planSlice.reducer })
// Al salir no queda nada de esa persona en el teléfono.
type State = ReturnType<typeof slices>
const reducer = (state: State | undefined, action: UnknownAction): State => slices(leave.match(action) ? undefined : state, action)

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
