import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaChangeProgram, supaReadProgram } from '@/packages/supabase/services/apiPrograms'
import { supaUpdateFollowers } from '@/packages/supabase/services/apiEnrollments'
import { supaCreateWorkout } from '@/packages/supabase/services/apiWorkouts'
import { changeProgram, loadProgram, markSent, resetProgram, setOffline } from '@/packages/store/slices/program.slice'
import type { ProgramChange, ProgramDayInterface, ProgramInterface, TemplateInterface } from '@/packages/types/ProgramInterface'
import { describeError } from '@/packages/utils/errors'
import { daysAt, MAX_PER_DAY, WARN_PER_DAY } from '@/packages/utils/program'
import { unwrap } from '@/packages/utils/result'
import { useAppSelector, useAppStore, useReduxStore } from './useAppStore'
import { useHydrate } from './useHydrate'

const RETRY = 15_000
let isSending = false // Un envío a la vez: cada uno necesita la versión que dejó el anterior.

export const useProgramStore = (initial: ProgramInterface, templates: TemplateInterface[]) => {
  const { getState, dispatch } = useReduxStore()
  const router = useRouter()
  const t = useTranslations('programs')
  const { attempt, notify, fail, isBusy } = useAppStore()
  const state = useAppSelector((s) => s.program)
  const program = useHydrate(initial, loadProgram)(state.data)
  const isMoved = useRef(false)

  const send = useCallback(async () => {
    if (isSending) return
    isSending = true
    try {
      for (;;) {
        const { data, pending } = getState().program
        if (!data || !pending.length) return
        const [next] = pending
        const { data: version, error } = await supaChangeProgram(browserDb(), data.id, data.version, next.id, next.changes)
        if (!error) {
          isMoved.current = true
          dispatch(markSent({ programId: data.id, id: next.id, version }))
          continue
        }
        const found = describeError(error)
        if ('key' in found && found.key === 'network') { dispatch(setOffline()); return }
        fail(error)
        const now = unwrap(await supaReadProgram(browserDb(), data.id))
        if (now) dispatch(resetProgram(now))
        return
      }
    } catch (error) { fail(error) } finally { isSending = false }
  }, [dispatch, fail, getState])

  // Sin señal: se intenta otra vez solo, y se avisa antes de cerrar la página.
  const isPending = state.pending.length > 0
  useEffect(() => {
    if (!isPending) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    const again = () => void send()
    const timer = setInterval(again, RETRY)
    window.addEventListener('beforeunload', warn)
    window.addEventListener('online', again)
    return () => { clearInterval(timer); window.removeEventListener('beforeunload', warn); window.removeEventListener('online', again) }
  }, [isPending, send])
  // Al salir se olvida la página que el navegador conservaba, para no volver a una vieja.
  useEffect(() => () => { if (isMoved.current) { isMoved.current = false; router.refresh() } }, [router])

  const change = (changes: ProgramChange[], isUndo?: boolean) => {
    if (!changes.length) return
    dispatch(changeProgram({ id: crypto.randomUUID(), changes, templates, isUndo }))
    void send()
  }
  const hasRoom = (week: number, weekday: number) => {
    const total = daysAt(program, week, weekday).length + 1
    if (total <= MAX_PER_DAY && total >= WARN_PER_DAY) notify(t('crowded', { total }))
    if (total <= MAX_PER_DAY) return true
    notify(t('full'))
    return false
  }
  const copyOf = (day: ProgramDayInterface, week: number): ProgramChange => ({ op: 'copy', id: crypto.randomUUID(), from_id: day.id, week, weekday: day.weekday })
  const add = (workoutId: string, week: number, weekday: number) => { if (hasRoom(week, weekday)) change([{ op: 'add', id: crypto.randomUUID(), workout_id: workoutId, week, weekday }]) }
  const remove = (id: string) => change([{ op: 'remove', id }])
  const move = (id: string, week: number, weekday: number) => {
    const day = program.days.find((d) => d.id === id)
    if (day && (day.week !== week || day.weekday !== weekday) && hasRoom(week, weekday)) change([{ op: 'move', id, week, weekday }])
  }
  // En las semanas donde ya está esa rutina ese día, o ya no cabe, no se pone.
  const repeat = (day: ProgramDayInterface) => {
    const changes = program.phases.map((_, i) => i + 1).filter((week) => {
      const there = daysAt(program, week, day.weekday)
      return week !== day.week && there.length < MAX_PER_DAY && !there.some((d) => (day.workoutId ? d.workoutId === day.workoutId : d.title === day.title))
    }).map((week) => copyOf(day, week))
    change(changes)
    notify(t('repeated', { count: changes.length }))
  }
  const addWeek = () => change([{ op: 'insert_week', week: program.phases.length + 1 }])
  const duplicateWeek = (week: number) => change([{ op: 'insert_week', week: week + 1 }, { op: 'phase', week: week + 1, phase: program.phases[week - 1] },
    ...program.days.filter((d) => d.week === week).map((d) => copyOf(d, week + 1))])
  const removeWeek = (week: number) => change([{ op: 'remove_week', week }])
  const setPhase = (week: number, phase: string) => { if (phase.trim() !== program.phases[week - 1]) change([{ op: 'phase', week, phase: phase.trim() }]) }
  const rename = (title: string, goal: string) => { if (title.trim() && (title.trim() !== program.title || goal.trim() !== program.goal)) change([{ op: 'rename', title: title.trim(), objective: goal.trim() }]) }
  const undo = () => { const last = state.undo.at(-1); if (last) change(last, true) }
  // Se arma en Rutinas y al tocar "Listo" regresa a este día.
  const startCreateWorkout = (title: string, discipline: string, week: number, weekday: number) => attempt('workout', async () => {
    const id = crypto.randomUUID()
    unwrap(await supaCreateWorkout(browserDb(), id, title, discipline))
    router.push(`/rutinas/${id}?programa=${program.id}&semana=${week}&dia=${weekday}`)
  })
  // Lo que ya siguen los atletas no cambia hasta que el coach lo pide.
  const startUpdate = (enrollmentIds: string[], today: string, replace: boolean) => attempt('followers', async () => {
    unwrap(await supaUpdateFollowers(browserDb(), program.id, enrollmentIds, today, replace))
    notify(t('followers.done', { count: enrollmentIds.length }))
    router.push('/rutinas/programas')
    router.refresh()
  })
  return { startUpdate, program, isPending, isOffline: state.isOffline, canUndo: state.undo.length > 0, isBusy, add, remove, move, repeat, addWeek, duplicateWeek, removeWeek, setPhase, rename, undo, startCreateWorkout, retry: () => void send() }
}
