'use client'

import { useTranslations } from 'next-intl'
import { useEffect } from 'react'
import { useAppSelector, useAppStore } from '@/packages/hooks/useStore/useAppStore'
import { IconButton } from './Button'

export const ToastHost = () => {
  const toast = useAppSelector((s) => s.ui.toast)
  const { closeToast } = useAppStore()
  const t = useTranslations('common')
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(closeToast, toast.tone === 'error' ? 9000 : 5000)
    return () => clearTimeout(timer)
  }, [toast, closeToast])
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-6 z-50 [body:has([data-bar])_&]:bottom-32 flex justify-center">
      {toast && (
        <div key={toast.text} className={`toast pointer-events-auto flex min-h-14 max-w-[640px] items-center gap-3 rounded-[28px] py-1.5 pr-2 pl-6 font-semibold shadow-[0_10px_30px_rgba(14,22,56,.3)] ${toast.tone === 'error' ? 'bg-err text-err-ink' : 'bg-night text-white'}`}>
          <span>{toast.tone === 'error' && <strong>{t('errorLabel')}: </strong>}{toast.text}</span>
          <IconButton icon="close" label={t('close')} onClick={closeToast} className="text-current! hover:bg-transparent!" />
        </div>
      )}
    </div>
  )
}
