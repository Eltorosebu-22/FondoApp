'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, type ReactNode } from 'react'
import { Button, IconButton } from './Button'

type Props = { open: boolean; onClose: () => void; title: string; note?: string; children?: ReactNode; footer?: ReactNode; side?: boolean }

// <dialog> nativo: atrapa el foco y cierra con Escape sin librerías.
export const Dialog = ({ open, onClose, title, note, children, footer, side }: Props) => {
  const ref = useRef<HTMLDialogElement>(null)
  const t = useTranslations('common')
  useEffect(() => {
    const box = ref.current
    if (!open || !box) return
    if (!box.open) box.showModal()
    // Next conserva la pantalla anterior oculta: sin cerrarla aquí, seguiría bloqueando la nueva.
    return () => box.close()
  }, [open])
  return (
    <dialog
      ref={ref} onClose={() => { if (!ref.current?.open) onClose() }} aria-label={title} onClick={(e) => { if (e.target === ref.current) onClose() }}
      className={`bg-bg p-0 text-ink ${side ? 'side mr-0 ml-auto h-dvh max-h-none w-full max-w-[480px]' : 'm-auto max-h-[88dvh] w-[calc(100%-32px)] max-w-[560px] rounded-card'}`}
    >
      {open && (
        <div className="flex max-h-[inherit] min-h-full flex-col gap-4 p-6">
          <div className="flex items-start justify-between gap-3">
            <div><h2 className="text-[22px] leading-7">{title}</h2>{note && <p className="pt-1 text-mute">{note}</p>}</div>
            <IconButton icon="close" label={t('close')} onClick={onClose} />
          </div>
          {children}
          {footer && <div className="mt-auto flex flex-wrap justify-end gap-2.5 pt-2">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}

export const ConfirmDialog = ({ open, onClose, title, text, confirm, keep, tone = 'danger', onConfirm, busy }: { open: boolean; onClose: () => void; title: string; text: ReactNode; confirm: string; keep?: string; tone?: 'danger' | 'primary'; onConfirm: () => void; busy?: boolean }) => {
  const t = useTranslations('common')
  return (
    <Dialog open={open} onClose={onClose} title={title} footer={<><Button tone="quiet" onClick={onClose}>{keep ?? t('cancel')}</Button><Button tone={tone} busy={busy} onClick={onConfirm}>{confirm}</Button></>}>
      <div className="text-mute">{text}</div>
    </Dialog>
  )
}
