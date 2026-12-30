import { useTranslations } from 'next-intl'
import { useCallback, useMemo } from 'react'
import { useDispatch, useSelector, useStore } from 'react-redux'
import { endBusy, hideToast, showToast, startBusy } from '@/packages/store/slices/ui.slice'
import type { AppStore, RootState } from '@/packages/store/store'
import { describeError } from '@/packages/utils/errors'

export const useAppDispatch = useDispatch.withTypes<AppStore['dispatch']>()
export const useReduxStore = useStore.withTypes<AppStore>()
export const useAppSelector = useSelector.withTypes<RootState>()

// Estado común: qué se está guardando, avisos en pantalla y errores en palabras claras.
export const useAppStore = () => {
  const dispatch = useAppDispatch()
  const busy = useAppSelector((s) => s.ui.busy)
  const t = useTranslations('common.error')

  const notify = useCallback((text: string) => dispatch(showToast({ text, tone: 'info' })), [dispatch])
  const fail = useCallback((error: unknown) => {
    const found = describeError(error)
    dispatch(showToast({ text: 'text' in found ? found.text : t(found.key), tone: 'error' }))
  }, [dispatch, t])

  // Envuelve toda mutación: el estado de guardado siempre se apaga. Devuelve si salió bien.
  const attempt = useCallback(async (key: string, action: () => Promise<void>): Promise<boolean> => {
    dispatch(startBusy(key))
    try {
      await action()
      return true
    } catch (error) {
      fail(error)
      return false
    } finally {
      dispatch(endBusy(key))
    }
  }, [dispatch, fail])

  const isBusy = useCallback((key: string) => busy.includes(key), [busy])
  const closeToast = useCallback(() => dispatch(hideToast()), [dispatch])
  return useMemo(() => ({ notify, fail, attempt, isBusy, closeToast }), [notify, fail, attempt, isBusy, closeToast])
}
