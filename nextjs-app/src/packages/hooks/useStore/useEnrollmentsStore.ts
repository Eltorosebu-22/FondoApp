import { useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaAssignProgram, supaEndProgram, supaPreviewProgram, supaUndoProgram } from '@/packages/supabase/services/apiEnrollments'
import { enrollmentsSlice, type EnrollmentsInterface } from '@/packages/store/slices/enrollments.slice'
import type { EnrollAs, EnrollmentInterface, PreviewInterface, ProgramPlanInterface } from '@/packages/types/EnrollmentInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useEnrollmentsStore = (initial: EnrollmentsInterface) => {
  const t = useTranslations('enrollments')
  const { data, save, isBusy } = useSection(enrollmentsSlice, (s) => s.enrollments.data, initial)
  // Lo último que se hizo, para "Deshacer". La base lo permite hasta un día después.
  const [last, setLast] = useState<{ id: string; text: string } | null>(null)
  const act = (text: string, action: (requestId: string) => Promise<unknown>) => save('enroll', async () => {
    const id = crypto.randomUUID()
    await action(id)
    setLast({ id, text })
  })
  const startAssign = (plan: ProgramPlanInterface, athletes: { athleteId: string; as: EnrollAs }[], anchor: string, start: string) =>
    act(t('assigned', { name: plan.title, count: athletes.length }), async (id) => { unwrap(await supaAssignProgram(browserDb(), id, plan.id, athletes, anchor, start)) })
  const startEnd = (e: EnrollmentInterface, name: string) => act(t('ended', { title: e.title, name }), async (id) => { unwrap(await supaEndProgram(browserDb(), id, e.id, data.today)) })
  const startUndo = () => save('enroll', async () => {
    if (!last) return
    unwrap(await supaUndoProgram(browserDb(), last.id))
    setLast(null)
  }, t('undone'))
  return { data, isBusy: isBusy('enroll'), last, forget: () => setLast(null), startAssign, startEnd, startUndo }
}

// Qué días ya tienen rutina, antes de confirmar. Los que cambian de principal se cuentan sin lo que se les va a quitar.
export const useProgramPreview = () => {
  const [state, setState] = useState<{ key: string; rows: PreviewInterface[] } | null>(null)
  const startPreview = useCallback(async (key: string, athletes: { athleteId: string; as: EnrollAs }[], dates: string[], start: string, end: string) => {
    const groups = [athletes.filter((a) => a.as !== 'replace'), athletes.filter((a) => a.as === 'replace')]
    const results = await Promise.all(groups.map((g, i) => (g.length ? supaPreviewProgram(browserDb(), g.map((a) => a.athleteId), dates, start, end, i === 1) : null)))
    // Sin señal se puede seguir: la base vuelve a revisar todo al asignar.
    setState({ key, rows: results.flatMap((r) => r?.data ?? []) })
  }, [])
  return { state, startPreview }
}
