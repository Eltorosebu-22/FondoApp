'use client'

import { useTranslations } from 'next-intl'
import { useState, type DragEvent } from 'react'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { BlockInterface, FormatInterface } from '@/packages/types/WorkoutInterface'
import { Button, IconButton } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { SelectField, TextArea, TextField } from '@/packages/ui/Field'
import { Icon } from '@/packages/ui/Icon'
import { blockText, durationText, itemText } from '@/packages/utils/workout'
import { FormatFields } from '../FormatFields'

type Props = {
  block: BlockInterface; index: number; total: number; isActive: boolean; names: Map<string, string>; units: UnitsInterface; formats: FormatInterface[]
  onActive: () => void; onEdit: (key: string) => void; onAdd: () => void; onDrop: (data: string, blockKey: string, before: string | null) => void
  onBlock: (part: Partial<BlockInterface>) => void; onMove: (by: number) => void; onRemove: () => void
}

export const BlockCard = ({ block, index, total, isActive, names, units, formats, onActive, onEdit, onAdd, onDrop, onBlock, onMove, onRemove }: Props) => {
  const t = useTranslations('builder')
  const [open, setOpen] = useState(false)
  const [over, setOver] = useState<string | null>(null)
  const drop = (event: DragEvent, before: string | null) => {
    event.preventDefault()
    event.stopPropagation()
    setOver(null)
    onDrop(event.dataTransfer.getData('text/plain'), block.key, before)
  }
  const hover = (event: DragEvent, key: string) => { event.preventDefault(); event.stopPropagation(); setOver(key) }
  const choices = formats.filter((f) => f.inUse || f.id === block.format_id)
  return (
    <section aria-label={block.name} onClick={onActive} onDragOver={(e) => hover(e, 'end')} onDragLeave={() => setOver(null)} onDrop={(e) => drop(e, null)} className={`rounded-card border-2 p-4 sm:p-5 ${isActive ? 'border-primary' : 'border-surface'}`}>
      <div className="flex items-center gap-2 pb-2">
        <div className="min-w-0 flex-1"><h2 className="truncate">{block.name}</h2><p className="text-mute">{blockText(block)}</p></div>
        <IconButton icon="up" label={t('block.up', { name: block.name })} disabled={index === 0} onClick={() => onMove(-1)} />
        <IconButton icon="down" label={t('block.down', { name: block.name })} disabled={index === total - 1} onClick={() => onMove(1)} />
        <IconButton icon="edit" label={t('block.edit', { name: block.name })} onClick={() => setOpen(true)} />
      </div>
      {block.notes && <p className="pb-2 whitespace-pre-line text-mute">{block.notes}</p>}
      <ul>
        {block.items.map((item) => {
          const name = names.get(item.exercise_id ?? '') ?? t('unknown')
          return (
            <li key={item.key} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', `puesto:${item.key}`)} onDragOver={(e) => hover(e, item.key)} onDrop={(e) => drop(e, item.key)} className={`border-t-2 ${over === item.key ? 'border-primary' : 'border-surface'}`}>
              <button type="button" onClick={() => onEdit(item.key)} className="flex min-h-16 w-full items-center gap-3 rounded-2xl px-1 py-2 text-left hover:bg-soft">
                <Icon name="drag" className="cursor-grab text-mute" />
                <span className="min-w-0 flex-1"><strong className="block">{name}</strong><span className="block text-mute">{itemText(item, units.weight) || t('noAmount')}{item.rest_ms ? ` · ${t('restText', { time: durationText(item.rest_ms) })}` : ''}</span>{item.superset_next && <span className="block text-[14px] font-semibold text-primary">{t('superset')}</span>}</span>
                <Icon name="right" size={18} className="text-mute" />
              </button>
            </li>
          )
        })}
      </ul>
      {!block.items.length && <p className={`rounded-[20px] border-2 border-dashed px-4 py-6 text-center text-mute ${over ? 'border-primary' : 'border-surface'}`}>{t('dropHere')}</p>}
      {block.items.length < 40 && <Button small tone="quiet" icon="plus" className="mt-3" onClick={onAdd}>{t('addExercise')}</Button>}
      <Dialog open={open} onClose={() => setOpen(false)} title={t('block.title')} footer={<><Button tone="danger" onClick={onRemove}>{t('block.remove')}</Button><Button onClick={() => setOpen(false)}>{t('done')}</Button></>}>
        <TextField label={t('block.name')} maxLength={60} defaultValue={block.name} onBlur={(e) => { if (e.target.value.trim()) onBlock({ name: e.target.value.trim() }) }} />
        <SelectField label={t('block.format')} value={block.format_id ?? ''} onChange={(e) => { const f = formats.find((x) => x.id === e.target.value); if (f) onBlock({ format_id: f.id, base_type: f.baseType, parameters: f.parameters }) }}>
          {!block.format_id && <option value="">{blockText(block)}</option>}
          {choices.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </SelectField>
        <FormatFields type={block.base_type} value={block.parameters ?? {}} onFields={(parameters) => onBlock({ parameters })} />
        <TextArea label={t('block.notes')} maxLength={500} defaultValue={block.notes} onBlur={(e) => onBlock({ notes: e.target.value.trim() || undefined })} />
      </Dialog>
    </section>
  )
}
