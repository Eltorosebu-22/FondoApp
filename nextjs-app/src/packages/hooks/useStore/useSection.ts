import type { UnknownAction } from '@reduxjs/toolkit'
import { useRouter } from 'next/navigation'
import type { RootState } from '@/packages/store/store'
import type { AppError, Result } from '@/packages/utils/result'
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
  // Varios a la vez, de 4 en 4. Si se va la señal o se llega al límite, no sigue intentando. Devuelve lo que no entró.
  const importAll = async <I,>(key: string, items: I[], action: (item: I) => Promise<Result<unknown>>, onStep: (done: number) => void): Promise<{ item: I; error: AppError }[]> => {
    const failed: { item: I; error: AppError }[] = []
    let next = 0
    let done = 0
    let stop: AppError | null = null
    await attempt(key, async () => {
      await Promise.all(Array.from({ length: 4 }, async () => {
        while (next < items.length) {
          const item = items[next++]
          const error: AppError | null = stop ?? (await action(item)).error
          if (error) failed.push({ item, error })
          if (error && ['network', '54000', 'PT402', '42501'].includes(error.code)) stop = error
          onStep(++done)
        }
      }))
      router.refresh()
    })
    return failed
  }
  const patch = (part: Partial<T>) => { dispatch(slice.actions.patch(part)) }
  return { data, save, importAll, patch, isBusy, notify }
}
