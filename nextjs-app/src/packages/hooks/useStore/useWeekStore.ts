import { browserDb } from '@/packages/supabase/client'
import { supaReadWeek } from '@/packages/supabase/services/apiDelivery'
import { askWeek, closeWeek, showWeek } from '@/packages/store/slices/week.slice'
import { unwrap } from '@/packages/utils/result'
import { addDays, weekOf } from '@/packages/utils/dates'
import { useAppDispatch, useAppSelector } from './useAppStore'
import { useSessionStore } from './useSessionStore'

// La semana de un atleta en un panel, sin salir de la lista. Solo lee.
export const useWeekStore = (today: string) => {
  const dispatch = useAppDispatch()
  const { session } = useSessionStore()
  const { athlete, from, week, isFailed } = useAppSelector((s) => s.week)
  const start = async (person: { id: string; name: string }, day: string) => {
    if (!session) return
    const key = { athleteId: person.id, from: weekOf(day, session.weekStart) }
    dispatch(askWeek({ athlete: person, from: key.from }))
    try {
      const workouts = unwrap(await supaReadWeek(browserDb(), session.tenantId, person.id, key.from))
      dispatch(showWeek({ ...key, week: { from: key.from, today, workouts } }))
    } catch {
      dispatch(showWeek({ ...key, week: null })) // El panel lo dice y ofrece intentar de nuevo.
    }
  }
  return {
    athlete, from, week, isFailed, weight: session?.weightUnit ?? 'kg',
    startOpen: (person: { id: string; name: string }) => start(person, today),
    startMove: (days: number) => { if (athlete) void start(athlete, addDays(from, days)) },
    startNow: () => { if (athlete) void start(athlete, today) },
    close: () => { dispatch(closeWeek()) },
  }
}
