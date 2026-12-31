import { useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaApplyCalendar, type CalendarChange } from '@/packages/supabase/services/apiDelivery'
import { supaAssignProgram, supaEndProgram, supaMoveProgram, supaPauseProgram, supaPreviewProgram, supaResumeProgram, supaSetGoal, supaUndoProgram } from '@/packages/supabase/services/apiEnrollments'
import { enrollmentsSlice, type EnrollmentsInterface } from '@/packages/store/slices/enrollments.slice'
import type { EnrollAs, EnrollmentInterface, MoveEnd, PreviewInterface, ProgramPlanInterface } from '@/packages/types/EnrollmentInterface'
import { inDay } from '@/packages/utils/dates'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useEnrollmentsStore = (initial: EnrollmentsInterface) => {
  const t = useTranslations('enrollments')
  const { data, save, isBusy, notify } = useSection(enrollmentsSlice, (s) => s.enrollments.data, initial)
  // Lo último que se hizo, para "Deshacer". La base lo permite hasta un día después.
  const [last, setLast] = useState<{ id: string; text: string; copied?: string[] } | null>(null)
  const act = (text: string, action: (requestId: string) => Promise<unknown>) => save('enroll', async () => {
    const id = crypto.randomUUID()
    await action(id)
    setLast({ id, text })
  })
  const startAssign = (plan: ProgramPlanInterface, athletes: { athleteId: string; as: EnrollAs }[], anchor: string, start: string, goal: EnrollmentInterface['goal'] = null) =>
    act(t('assigned', { name: plan.title, count: athletes.length }), async (id) => {
      const rows = athletes.map((a) => ({ ...a, id: crypto.randomUUID() }))
      unwrap(await supaAssignProgram(browserDb(), id, plan.id, rows, anchor, start))
      // El programa ya quedó puesto: si la fecha no entra, se avisa y no se repite la asignación.
      if (goal && (await supaSetGoal(browserDb(), rows.map((r) => r.id), goal)).error) notify(t('goal.failed'))
    })
  const startEnd = (e: EnrollmentInterface, name: string) => act(t('ended', { title: e.title, name }), async (id) => { unwrap(await supaEndProgram(browserDb(), id, e.id, data.today)) })
  const startMove = (list: EnrollmentInterface[], from: string, days: number, end: MoveEnd, loose: boolean) =>
    act(t('move.done', { days }), async (id) => { unwrap(await supaMoveProgram(browserDb(), id, list.map((e) => e.id), from, days, end, loose)) })
  const startPause = (list: EnrollmentInterface[], from: string, until: string | null, end: MoveEnd, loose: boolean) =>
    act(until ? t('pause.done', { date: inDay(until) }) : t('pause.doneOpen'), async (id) => { unwrap(await supaPauseProgram(browserDb(), id, list.map((e) => e.id), from, until, end, loose)) })
  const startResume = (list: EnrollmentInterface[], on: string, end: MoveEnd) =>
    act(t('resume.done', { date: inDay(on) }), async (id) => { unwrap(await supaResumeProgram(browserDb(), id, list.map((e) => e.id), on, end)) })
  const startGoal = (e: EnrollmentInterface, goal: EnrollmentInterface['goal']) => save('enroll', async () => { unwrap(await supaSetGoal(browserDb(), [e.id], goal)) }, t(goal ? 'goal.saved' : 'goal.removed'))
  const startCopy = (changes: CalendarChange[]) => save('enroll', async () => {
    unwrap(await supaApplyCalendar(browserDb(), changes))
    setLast({ id: '', text: t('copy.done', { count: changes.length }), copied: changes.map((c) => c.id) })
  })
  const startUndo = () => save('enroll', async () => {
    if (!last) return
    unwrap(last.copied ? await supaApplyCalendar(browserDb(), last.copied.map((id) => ({ op: 'cancel', id }))) : await supaUndoProgram(browserDb(), last.id))
    setLast(null)
  }, t('undone'))
  return { data, isBusy: isBusy('enroll'), last, forget: () => setLast(null), startAssign, startEnd, startMove, startPause, startResume, startGoal, startCopy, startUndo }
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
