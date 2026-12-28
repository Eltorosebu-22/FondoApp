import type { UnknownAction } from '@reduxjs/toolkit'
import { useLayoutEffect, useEffect, useState } from 'react'
import { useAppDispatch } from './useAppStore'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

// Pasa al store lo que leyó el servidor. Hasta entonces, y en el HTML inicial, se usa `initial`.
export const useHydrate = <T>(initial: T, load: (data: T) => UnknownAction): ((stored: T | null) => T) => {
  const dispatch = useAppDispatch()
  const [loaded, setLoaded] = useState<T | null>(null)
  useBeforePaint(() => {
    dispatch(load(initial))
    setLoaded(initial)
  }, [dispatch, initial, load])
  return (stored) => (loaded === initial && stored ? stored : initial)
}
