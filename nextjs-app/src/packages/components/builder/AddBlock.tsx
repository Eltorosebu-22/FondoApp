'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { BlockInterface, FormatInterface } from '@/packages/types/WorkoutInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { TextField } from '@/packages/ui/Field'
import { blockText } from '@/packages/utils/workout'

export const AddBlock = ({ formats, onAdd }: { formats: FormatInterface[]; onAdd: (block: Omit<BlockInterface, 'key' | 'items'>) => void }) => {
  const t = useTranslations('builder')
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const pick = (f: FormatInterface) => {
    onAdd({ name: name.trim() || f.name, base_type: f.baseType, format_id: f.id, parameters: f.parameters })
    setOpen(false)
    setName('')
  }
  return (
    <>
      <Button tone="outline" icon="plus" className="self-start" onClick={() => setOpen(true)}>{t('block.add')}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('block.add')} note={t('block.addText')}>
        <TextField label={t('block.name')} hint={t('block.nameHint')} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <ul className="grid gap-2 sm:grid-cols-2">
          {formats.map((f) => { const detail = blockText({ key: '', name: '', items: [], base_type: f.baseType, parameters: f.parameters }); return <li key={f.id}><button type="button" onClick={() => pick(f)} className="min-h-14 w-full rounded-[20px] border-2 border-surface px-4 py-2 text-left hover:border-link"><strong className="block">{f.name}</strong>{detail !== f.name && <span className="text-[14px] leading-5 text-mute">{detail}</span>}</button></li> })}
        </ul>
      </Dialog>
    </>
  )
}
