'use client'

import type { ReactNode } from 'react'
import { useIsWide } from '@/packages/hooks/useIsWide'
import { Dialog } from './Dialog'

// El editor de lo que se eligió en la lista: al lado en pantallas anchas, encima en las demás.
export const SidePanel = ({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) => useIsWide()
  ? <section aria-label={title} className="sticky top-8 flex max-h-[calc(100dvh-64px)] flex-col gap-4 overflow-y-auto rounded-card border-2 border-link bg-bg p-5">{children}</section>
  : <Dialog open side onClose={onClose} title={title}>{children}</Dialog>
