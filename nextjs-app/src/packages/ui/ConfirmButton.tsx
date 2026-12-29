'use client'

import { useState } from 'react'
import { Button } from './Button'
import { ConfirmDialog } from './Dialog'

type Props = { label: string; title: string; text: string; busy?: boolean; small?: boolean; onConfirm: () => Promise<unknown> }

// Botón para lo que no se puede deshacer: pregunta antes de hacerlo.
export const ConfirmButton = ({ label, title, text, busy, small, onConfirm }: Props) => {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Button tone="danger" small={small} busy={busy} onClick={() => setAsking(true)}>{label}</Button>
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} title={title} text={text} confirm={label} busy={busy} onConfirm={async () => { await onConfirm(); setAsking(false) }} />
    </>
  )
}
