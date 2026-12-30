'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { useCatalogStore } from '@/packages/hooks/useStore/useCatalogStore'
import { FormatForm } from '@/packages/components/FormatForm'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Switch } from '@/packages/ui/Field'
import { Card } from '@/packages/ui/Layout'
import { blockText } from '@/packages/utils/workout'

export const FormatsCard = ({ store, canEdit }: { store: ReturnType<typeof useCatalogStore>; canEdit: boolean }) => {
  const t = useTranslations('exercises.formats')
  const { catalog, isBusy, startUseFormat, startCreateFormat, startArchiveFormat } = store
  const [open, setOpen] = useState(false)
  return (
    <Card title={t('title')} note={t('note')} action={canEdit && <Button small tone="outline" icon="plus" onClick={() => setOpen(true)}>{t('new')}</Button>}>
      <div className="max-h-[420px] overflow-y-auto pr-2">
        {catalog.formats.map((f) => (
          <div key={f.id} className="border-t border-surface">
            {f.mine
              ? <div className="flex min-h-[76px] items-center justify-between gap-3"><span><strong className="block">{f.name}</strong><span className="text-mute">{blockText({ key: '', name: '', items: [], base_type: f.baseType, parameters: f.parameters })}</span></span>{canEdit && <Button small tone="quiet" busy={isBusy(f.id)} onClick={() => startArchiveFormat(f)}>{t('remove')}</Button>}</div>
              : <Switch label={f.name} hint={blockText({ key: '', name: '', items: [], base_type: f.baseType, parameters: f.parameters })} checked={f.inUse} disabled={!canEdit} busy={isBusy(f.id)} onToggle={() => startUseFormat(f)} />}
          </div>
        ))}
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('new')} note={t('newText')}>
        <FormatForm isSaving={isBusy('format')} onSave={async (name, type, parameters) => { if (await startCreateFormat(name, type, parameters)) setOpen(false) }} />
      </Dialog>
    </Card>
  )
}
