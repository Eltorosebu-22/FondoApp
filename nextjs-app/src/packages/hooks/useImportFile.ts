import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { ImportInterface, ProblemInterface } from '@/packages/utils/importing'
import type { AppError } from '@/packages/utils/result'
import { describeError } from '@/packages/utils/errors'
import { readTable } from '@/packages/utils/xlsx'

type Source<T> = { sheet: string; read: (table: string[][]) => Promise<ImportInterface<T> | null>; save: (items: T[], onStep: (done: number) => void) => Promise<{ item: T; error: AppError }[]>; nameOf: (item: T) => string }
export type ImportStep<T> =
  | { at: 'pick'; error?: string }
  | { at: 'review'; found: ImportInterface<T> }
  | { at: 'saving'; done: number; total: number }
  | { at: 'done'; saved: number; failed: { name: string; reason: string }[] }

// Elegir archivo → revisar → guardar → resultado. Nada se guarda sin pasar por la revisión.
export const useImportFile = <T>({ sheet, read, save, nameOf }: Source<T>) => {
  const t = useTranslations('importing')
  const common = useTranslations('common.error')
  const [step, setStep] = useState<ImportStep<T>>({ at: 'pick' })
  const [isReading, setIsReading] = useState(false)
  const startRead = async (file: File) => {
    setIsReading(true)
    try {
      const found = await read(await readTable(file, sheet))
      if (!found) setStep({ at: 'pick', error: t('error.columns') })
      else if (!found.ready.length && !found.problems.length) setStep({ at: 'pick', error: t('error.empty') })
      else setStep({ at: 'review', found })
    } catch (error) {
      const { message } = error as Error
      setStep({ at: 'pick', error: t(`error.${message === 'size' || message === 'format' ? message : 'read'}`) })
    } finally {
      setIsReading(false)
    }
  }
  const startSave = async (items: T[]) => {
    setStep({ at: 'saving', done: 0, total: items.length })
    const failed = await save(items, (done) => setStep({ at: 'saving', done, total: items.length }))
    setStep({ at: 'done', saved: items.length - failed.length, failed: failed.map(({ item, error }) => { const found = describeError(error); return { name: nameOf(item), reason: 'text' in found ? found.text : common(found.key) } }) })
  }
  const problemText = (p: ProblemInterface) => t(`problem.${p.key}`, { value: p.value })
  return { step, isReading, startRead, startSave, problemText, restart: () => setStep({ at: 'pick' }) }
}
