import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaCopyProgram, supaCreateProgram, supaDeleteProgram } from '@/packages/supabase/services/apiPrograms'
import { programsSlice, type ProgramsInterface } from '@/packages/store/slices/programs.slice'
import type { ProgramRowInterface } from '@/packages/types/ProgramInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useProgramsStore = (initial: ProgramsInterface) => {
  const router = useRouter()
  const t = useTranslations('programs')
  const { data, save, isBusy } = useSection(programsSlice, (s) => s.programs.data, initial)
  const startCreate = (title: string, weeks: number) => save('create', async () => {
    const id = crypto.randomUUID()
    unwrap(await supaCreateProgram(browserDb(), id, title, weeks))
    router.push(`/rutinas/programas/${id}`)
  })
  const startCopy = (program: ProgramRowInterface) => save(program.id, async () => { unwrap(await supaCopyProgram(browserDb(), program.id, crypto.randomUUID())) }, t('copied', { name: program.title }))
  const startDelete = (program: ProgramRowInterface) => save(program.id, async () => { unwrap(await supaDeleteProgram(browserDb(), program.id, !program.deleted)) }, t(program.deleted ? 'restored' : 'deleted', { name: program.title }))
  return { data, isBusy, startCreate, startCopy, startDelete }
}
