import type { ReactNode } from 'react'

const LOOK = 'flex w-full flex-wrap items-center gap-4 rounded-card border-2 bg-bg p-4 text-left sm:px-[18px]'
// Renglón de una lista que se abre a un lado. El elegido lleva el borde azul. Sin onPick solo se lee.
export const PickRow = ({ isPicked, onPick, children }: { isPicked: boolean; onPick?: () => void; children: ReactNode }) => onPick
  ? <button type="button" aria-pressed={isPicked} onClick={onPick} className={`${LOOK} ${isPicked ? 'border-link' : 'border-surface hover:bg-outline-over'}`}>{children}</button>
  : <div className={`${LOOK} border-surface`}>{children}</div>
