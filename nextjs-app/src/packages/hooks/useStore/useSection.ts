import type { UnknownAction } from '@reduxjs/toolkit'
import { useRouter } from 'next/navigation'
import type { RootState } from '@/packages/store/store'
import { useAppDispatch, useAppSelector, useAppStore } from './useAppStore'
import { useHydrate } from './useHydrate'

type Slice<T> = { actions: { load: (data: T) => UnknownAction; patch: (data: Partial<T>) => UnknownAction } }

// Lo común de cada pantalla: datos del servidor en el store y guardar → avisar → volver a leer.
export const useSection = <T extends object>(slice: Slice<T>, select: (state: RootState) => T | null, initial: T) => {
  const router = useRouter()
  const dispatch = useAppDispatch()
  const { attempt, notify, isBusy } = useAppStore()
  const data = useHydrate(initial, slice.actions.load)(useAppSelector(select))
  const save = (key: string, action: () => Promise<unknown>, done?: string) => attempt(key, async () => {
    await action()
    if (done) notify(done)
    router.refresh()
  })
  const patch = (part: Partial<T>) => { dispatch(slice.actions.patch(part)) }
  return { data, save, patch, isBusy, notify }
}
