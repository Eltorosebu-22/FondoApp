'use client'

import { useTranslations } from 'next-intl'
import { useRef } from 'react'
import { useImportFile } from '@/packages/hooks/useImportFile'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Meter } from '@/packages/ui/Layout'
import { Note } from '@/packages/ui/Note'
import { downloadFile, writeXlsx, type SheetInterface } from '@/packages/utils/xlsx'

type Props<T> = Parameters<typeof useImportFile<T>>[0] & { kind: 'exercises' | 'workouts'; detailOf: (item: T) => string; template: () => Promise<SheetInterface[] | null>; onClose: () => void }

export const ImportDialog = <T,>({ kind, detailOf, template, onClose, ...source }: Props<T>) => {
  const t = useTranslations('importing')
  const input = useRef<HTMLInputElement>(null)
  const { step, isReading, startRead, startSave, problemText, restart } = useImportFile(source)
  const isSaving = step.at === 'saving'
  const getTemplate = async () => { const sheets = await template(); if (sheets) downloadFile(writeXlsx(sheets), `afondo-${t(`${kind}.file`)}.xlsx`) }
  return (
    // Cerrar a la mitad no detiene lo que ya se está guardando: por eso no se deja.
    <Dialog open side onClose={() => { if (!isSaving) onClose() }} title={t(`${kind}.title`)} note={t(`${kind}.note`)}>
      {step.at === 'pick' && (
        <>
          <ol className="flex flex-col divide-y divide-surface border-y border-surface">
            <li className="flex flex-wrap items-center gap-3 py-4"><div className="min-w-0 flex-1 basis-52"><strong className="block">{t('template')}</strong><span className="text-mute">{t(`${kind}.template`)}</span></div><Button small tone="outline" onClick={getTemplate}>{t('download')}</Button></li>
            <li className="flex flex-wrap items-center gap-3 py-4">
              <div className="min-w-0 flex-1 basis-52"><strong className="block">{t('file')}</strong><span className="text-mute">{t('fileText')}</span></div>
              <Button small busy={isReading} onClick={() => input.current?.click()}>{t('choose')}</Button>
              <input ref={input} type="file" hidden aria-label={t('choose')} accept=".xlsx,.csv" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void startRead(file) }} />
            </li>
          </ol>
          {step.error && <Note tone="err">{step.error}</Note>}
        </>
      )}
      {step.at === 'review' && (
        <>
          {step.found.ready.length > 0 && (
            <section>
              <h3 className="pb-2 font-bold">{t(`${kind}.ready`, { count: step.found.ready.length })}</h3>
              <ul className="max-h-[38dvh] divide-y divide-surface overflow-y-auto border-y border-surface" tabIndex={0} aria-label={t(`${kind}.ready`, { count: step.found.ready.length })}>
                {step.found.ready.map((item, i) => <li key={i} className="py-2"><strong className="block break-words">{source.nameOf(item)}</strong><span className="text-mute">{detailOf(item)}</span></li>)}
              </ul>
            </section>
          )}
          {step.found.problems.length > 0 && (
            <section>
              <h3 className="font-bold">{t('skipped', { count: step.found.problems.length })}</h3>
              <p className="pb-2 text-mute">{t(`${kind}.skippedText`)}</p>
              <ul className="max-h-[30dvh] divide-y divide-surface overflow-y-auto border-y border-surface" tabIndex={0} aria-label={t('skipped', { count: step.found.problems.length })}>
                {step.found.problems.map((p, i) => <li key={i} className="flex gap-3 py-2"><strong className="w-16 shrink-0 tabular-nums">{t('row', { row: p.row })}</strong><span className="min-w-0 break-words">{problemText(p)}</span></li>)}
              </ul>
            </section>
          )}
          <div className="mt-auto flex flex-wrap gap-2.5 pt-2">
            <Button tone="quiet" onClick={restart}>{t('another')}</Button>
            {step.found.ready.length > 0 && <Button className="flex-1" onClick={() => startSave(step.found.ready)}>{t(`${kind}.save`, { count: step.found.ready.length })}</Button>}
          </div>
        </>
      )}
      {step.at === 'saving' && <div role="status" className="flex flex-col gap-3"><p>{t('saving', { done: step.done, total: step.total })}</p><Meter label={t('progress')} value={Math.round((step.done / step.total) * 100)} /><p className="text-mute">{t('wait')}</p></div>}
      {step.at === 'done' && (
        <>
          {step.saved > 0 && <Note tone="ok" live>{t(`${kind}.saved`, { count: step.saved })}</Note>}
          {step.failed.length > 0 && <Note tone="err"><strong className="block">{t('failed', { count: step.failed.length })}</strong><ul>{step.failed.slice(0, 20).map((f, i) => <li key={i} className="break-words">{f.name}: {f.reason}</li>)}</ul></Note>}
          <div className="mt-auto pt-2"><Button className="w-full" onClick={onClose}>{t('close')}</Button></div>
        </>
      )}
    </Dialog>
  )
}
