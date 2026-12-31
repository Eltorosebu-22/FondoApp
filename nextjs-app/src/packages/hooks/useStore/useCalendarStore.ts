import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaApplyCalendar, supaReadAssignments, type CalendarChange } from '@/packages/supabase/services/apiDelivery'
import { calendarSlice } from '@/packages/store/slices/calendar.slice'
import type { CalendarInterface } from '@/packages/types/CalendarInterface'
import type { AssignmentInterface } from '@/packages/types/AthleteDetailInterface'
import { addDays } from '@/packages/utils/dates'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'
import { useSessionStore } from './useSessionStore'

// La base aplica todos los cambios o ninguno, y avisa una sola vez a cada atleta.
export const useCalendarStore = (initial: CalendarInterface) => {
  const t = useTranslations('calendar')
  const { data: calendar, save, isBusy, notify } = useSection(calendarSlice, (s) => s.calendar.data, initial)
  const startApply = (changes: CalendarChange[], done = t('saved')) => save('calendar', async () => { unwrap(await supaApplyCalendar(browserDb(), changes)) }, done)
  return { calendar, isSaving: isBusy('calendar'), notify, startApply }
}

// Lo que ya tiene cada quien en una semana, para avisar antes de copiar. null mientras carga. Sin señal se sigue: la base vuelve a revisar.
export const useWeekLoad = (from: string): AssignmentInterface[] | null => {
  const tenantId = useSessionStore().session?.tenantId
  const [state, setState] = useState<{ from: string; rows: AssignmentInterface[] } | null>(null)
  useEffect(() => {
    if (!tenantId) return
    let isOn = true
    void supaReadAssignments(browserDb(), tenantId, from, addDays(from, 6)).then(({ data }) => { if (isOn) setState({ from, rows: data ?? [] }) })
    return () => { isOn = false }
  }, [from, tenantId])
  return state?.from === from ? state.rows : null
}
