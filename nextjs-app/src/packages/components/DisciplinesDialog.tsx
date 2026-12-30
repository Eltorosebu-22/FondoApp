'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { useDisciplinesStore } from '@/packages/hooks/useStore/useDisciplinesStore'
import type { DisciplineInterface } from '@/packages/types/WorkoutInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Switch, TextField } from '@/packages/ui/Field'

type Props = { open: boolean; types: DisciplineInterface[]; onClose: () => void; onCreated: (code: string) => void }

// Qué tipos de rutina le salen al coach al elegir, y los que agrega él.
export const DisciplinesDialog = ({ open, types, onClose, onCreated }: Props) => {
  const t = useTranslations('workouts.types')
  const { isBusy, startUse, startRename, startCreate } = useDisciplinesStore()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<{ code: string; name: string } | null>(null)
  const isLast = types.filter((x) => x.inUse).length === 1
  const add = async (e: FormEvent) => {
    e.preventDefault()
    const code = await startCreate(name.trim())
    if (code) { setName(''); onCreated(code) }
  }
  const rename = async (e: FormEvent) => { e.preventDefault(); if (editing && await startRename(editing.code, editing.name.trim())) setEditing(null) }
  const field = { required: true, minLength: 2, maxLength: 30, pattern: '.*\\S.*\\S.*' }
  return (
    <Dialog open={open} onClose={() => { setEditing(null); onClose() }} title={t('title')} note={t('note')}>
      <form onSubmit={add} className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1"><TextField label={t('add')} placeholder={t('example')} {...field} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <Button type="submit" tone="outline" busy={!editing && isBusy('discipline')}>{t('save')}</Button>
      </form>
      <ul>
        {types.map((type) => (
          <li key={type.code} className="border-t border-surface">
            {editing?.code === type.code
              ? <form onSubmit={rename} className="flex flex-wrap items-end gap-3 py-3"><div className="min-w-[200px] flex-1"><TextField label={t('newName')} autoFocus {...field} value={editing.name} onChange={(e) => setEditing({ code: type.code, name: e.target.value })} /></div><Button type="submit" busy={isBusy('discipline')}>{t('rename')}</Button></form>
              : <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><Switch label={type.name} hint={type.mine ? t('mine') : undefined} checked={type.inUse} disabled={type.inUse && isLast} busy={isBusy(type.code)} onToggle={() => startUse(type)} /></div>{type.mine && <Button small tone="text" onClick={() => setEditing({ code: type.code, name: type.name })}>{t('edit')}<span className="sr-only"> {type.name}</span></Button>}</div>}
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
