'use client'

import { useTranslations } from 'next-intl'
import { useState, type DragEvent } from 'react'
import type { AiMarks } from '@/packages/store/slices/builder.slice'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { BlockInterface, FormatInterface } from '@/packages/types/WorkoutInterface'
import { Button, IconButton } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { SelectField, TextArea, TextField } from '@/packages/ui/Field'
import { Icon } from '@/packages/ui/Icon'
import { blockText, durationText, isUnresolved, itemText } from '@/packages/utils/workout'
import { FormatFields } from '../FormatFields'
import { ReviewList } from './ReviewList'

type Props = {
  block: BlockInterface; index: number; total: number; isActive: boolean; names: Map<string, string>; ai: AiMarks; units: UnitsInterface; formats: FormatInterface[]
  lastOf: (exerciseId?: string) => string
  onActive: () => void; onEdit: (key: string) => void; onAdd: () => void; onDrop: (data: string, blockKey: string, before: string | null) => void
  onBlock: (part: Partial<BlockInterface>) => void; onMove: (by: number) => void; onRemove: () => void; onReviewed: () => void
}

export const BlockCard = ({ block, index, total, isActive, names, ai, units, formats, lastOf, onActive, onEdit, onAdd, onDrop, onBlock, onMove, onRemove, onReviewed }: Props) => {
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
    <section aria-label={`${index + 1}. ${block.name}`} onClick={onActive} onDragOver={(e) => hover(e, 'end')} onDragLeave={() => setOver(null)} onDrop={(e) => drop(e, null)} className={`rounded-card border-2 bg-surface p-3 sm:p-4 ${isActive ? 'border-link' : 'border-transparent'}`}>
      <div className="flex items-center gap-2 pb-2 pl-2 [&_button]:hover:bg-bg!">
        <div className="min-w-0 flex-1"><h2 className="truncate">{block.name}</h2><p className="text-mute">{blockText(block)}</p></div>
        <IconButton icon="up" label={t('block.up', { name: block.name })} disabled={index === 0} onClick={() => onMove(-1)} />
        <IconButton icon="down" label={t('block.down', { name: block.name })} disabled={index === total - 1} onClick={() => onMove(1)} />
        <IconButton icon="edit" label={t('block.edit', { name: block.name })} onClick={() => setOpen(true)} />
      </div>
      {block.notes && <p className="pb-2 whitespace-pre-line text-mute">{block.notes}</p>}
      {ai.review[block.key] && <div className="flex flex-wrap items-center justify-between gap-x-3 pb-2"><ReviewList list={ai.review[block.key]} /><Button small tone="text" onClick={onReviewed}>{t('ai.reviewed')}</Button></div>}
      <ul className="flex flex-col gap-2">
        {block.items.map((item) => {
          const name = names.get(item.exercise_id ?? '') ?? ai.missing[item.key]?.name ?? t('unknown')
          const isMissing = isUnresolved(item)
          const written = ai.written[item.key]
          const last = lastOf(item.exercise_id)
          return (
            <li key={item.key} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', `puesto:${item.key}`)} onDragOver={(e) => hover(e, item.key)} onDrop={(e) => drop(e, item.key)} className={`rounded-[20px] border-2 bg-bg ${over === item.key ? 'border-link' : isMissing ? 'border-warn-ink' : 'border-transparent'}`}>
              <button type="button" onClick={() => onEdit(item.key)} className="flex min-h-14 w-full flex-wrap items-center gap-x-3 rounded-[18px] px-3 py-2 text-left hover:bg-outline-over">
                <Icon name="drag" className="cursor-grab text-mute" />
                <span className="min-w-0 flex-1"><strong className="block break-words">{name}</strong>{item.rest_ms ? <span className="block text-[14px] leading-5 text-mute">{t('restText', { time: durationText(item.rest_ms) })}</span> : null}{last && <span className="block text-[14px] leading-5 font-semibold text-link">{last}</span>}{item.superset_next && <span className="block text-[14px] font-semibold text-link">{t('superset')}</span>}{isMissing && <strong className="block text-[14px] leading-5 text-warn-ink">{t('ai.missing')}</strong>}{written && <span className="block text-[14px] leading-5 text-mute">{t('ai.written', { name: written })}</span>}<ReviewList list={ai.review[item.key]} /></span>
                <strong className={`max-w-[60%] text-right ${itemText(item, units.weight) ? '' : 'font-normal text-mute'}`}>{itemText(item, units.weight) || t('noAmount')}</strong>
              </button>
            </li>
          )
        })}
      </ul>
      {!block.items.length && <p className={`rounded-[20px] border-2 border-dashed bg-bg px-4 py-6 text-center text-mute ${over ? 'border-link' : 'border-edge'}`}>{t('dropHere')}</p>}
      {block.items.length < 40 && <Button small tone="text" icon="plus" className="mt-2" onClick={onAdd}>{t('addExercise')}</Button>}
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
