'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import type { useCatalogStore } from '@/packages/hooks/useStore/useCatalogStore'
import type { BaseType, FormatParameters } from '@/packages/types/WorkoutInterface'
import { FormatFields } from '@/packages/components/FormatFields'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { SelectField, Switch, TextField } from '@/packages/ui/Field'
import { Card } from '@/packages/ui/Layout'
import { blockText } from '@/packages/utils/workout'

const TYPES: BaseType[] = ['sets', 'amrap', 'emom', 'for_time', 'intervals', 'free']

export const FormatsCard = ({ store, canEdit }: { store: ReturnType<typeof useCatalogStore>; canEdit: boolean }) => {
  const t = useTranslations('exercises.formats')
  const { catalog, isBusy, startUseFormat, startCreateFormat, startArchiveFormat } = store
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState<BaseType>('amrap')
  const [parameters, setParameters] = useState<FormatParameters>({ time_cap_ms: 720_000 })
  const submit = async (e: FormEvent) => { e.preventDefault(); if (await startCreateFormat(name.trim(), type, parameters)) { setOpen(false); setName('') } }
  return (
    <Card title={t('title')} note={t('note')} action={canEdit && <Button small tone="outline" icon="plus" onClick={() => setOpen(true)}>{t('new')}</Button>}>
      <div className="max-h-[420px] overflow-y-auto pr-2">
        {catalog.formats.map((f) => (
          <div key={f.id} className="border-t border-surface">
            {f.mine
              ? <div className="flex min-h-[60px] items-center justify-between gap-3"><span><strong className="block">{f.name}</strong><span className="text-[14px] text-mute">{blockText({ key: '', name: '', items: [], base_type: f.baseType, parameters: f.parameters })}</span></span>{canEdit && <Button small tone="quiet" busy={isBusy(f.id)} onClick={() => startArchiveFormat(f)}>{t('remove')}</Button>}</div>
              : <Switch label={f.name} hint={blockText({ key: '', name: '', items: [], base_type: f.baseType, parameters: f.parameters })} checked={f.inUse} disabled={!canEdit || isBusy(f.id)} onToggle={() => startUseFormat(f)} />}
          </div>
        ))}
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('new')} note={t('newText')}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <TextField label={t('name')} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <SelectField label={t('type')} value={type} onChange={(e) => { setType(e.target.value as BaseType); setParameters({}) }}>{TYPES.map((x) => <option key={x} value={x}>{t(`types.${x}`)}</option>)}</SelectField>
          <FormatFields type={type} value={parameters} onFields={setParameters} />
          <Button type="submit" busy={isBusy('format')}>{t('save')}</Button>
        </form>
      </Dialog>
    </Card>
  )
}
