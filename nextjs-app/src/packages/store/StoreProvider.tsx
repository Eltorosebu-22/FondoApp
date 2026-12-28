'use client'

import { useState, type ReactNode } from 'react'
import { Provider } from 'react-redux'
import { makeStore } from './store'

// Uno por pestaña y, en el servidor, uno por petición: nunca se comparte entre personas.
export const StoreProvider = ({ children }: { children: ReactNode }) => {
  const [store] = useState(makeStore)
  return <Provider store={store}>{children}</Provider>
}
