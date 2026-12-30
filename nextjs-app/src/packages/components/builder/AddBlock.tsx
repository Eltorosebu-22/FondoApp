'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { BaseType, BlockInterface, FormatInterface, FormatParameters } from '@/packages/types/WorkoutInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { TextField } from '@/packages/ui/Field'
import { blockText } from '@/packages/utils/workout'
import { FormatForm } from '../FormatForm'

type Props = {
  formats: FormatInterface[]; canCreate: boolean; isSaving: boolean
  onAdd: (block: Omit<BlockInterface, 'key' | 'items'>) => void; onCreate: (name: string, type: BaseType, parameters: FormatParameters) => Promise<string | null>
}
export const AddBlock = ({ formats, canCreate, isSaving, onAdd, onCreate }: Props) => {
  const t = useTranslations('builder')
  const [open, setOpen] = useState(false)
  const [isNew, setIsNew] = useState(false)
  const [name, setName] = useState('')
  const show = (on: boolean) => { setOpen(on); setIsNew(false) }
  const add = (format: Pick<FormatInterface, 'id' | 'name' | 'baseType' | 'parameters'>) => {
    onAdd({ name: name.trim() || format.name, base_type: format.baseType, format_id: format.id, parameters: format.parameters })
    show(false)
    setName('')
  }
  const create = async (formatName: string, baseType: BaseType, parameters: FormatParameters) => {
    const id = await onCreate(formatName, baseType, parameters)
    if (id) add({ id, name: formatName, baseType, parameters })
  }
  return (
    <>
      <Button tone="outline" icon="plus" className="self-start" onClick={() => show(true)}>{t('block.add')}</Button>
      <Dialog open={open} onClose={() => show(false)} title={t(isNew ? 'block.newFormat' : 'block.add')} note={t(isNew ? 'block.newFormatText' : 'block.addText')}>
        {isNew ? <><FormatForm isSaving={isSaving} onSave={create} /><Button tone="text" onClick={() => setIsNew(false)}>{t('back')}</Button></> : <>
          <TextField label={t('block.name')} hint={t('block.nameHint')} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <ul className="grid gap-2 sm:grid-cols-2">
            {formats.map((f) => { const detail = blockText({ key: '', name: '', items: [], base_type: f.baseType, parameters: f.parameters }); return <li key={f.id}><button type="button" onClick={() => add(f)} className="min-h-14 w-full rounded-[20px] border-2 border-surface px-4 py-2 text-left hover:border-link"><strong className="block">{f.name}</strong>{detail !== f.name && <span className="text-[14px] leading-5 text-mute">{detail}</span>}</button></li> })}
          </ul>
          {canCreate && <Button tone="outline" icon="plus" onClick={() => setIsNew(true)}>{t('block.createFormat')}</Button>}
        </>}
      </Dialog>
    </>
  )
}
