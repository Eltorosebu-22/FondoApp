import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaApplyCalendar, type CalendarChange } from '@/packages/supabase/services/apiDelivery'
import { calendarSlice } from '@/packages/store/slices/calendar.slice'
import type { CalendarInterface } from '@/packages/types/CalendarInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

// La base aplica todos los cambios o ninguno, y avisa una sola vez a cada atleta.
export const useCalendarStore = (initial: CalendarInterface) => {
  const t = useTranslations('calendar')
  const { data: calendar, save, isBusy, notify } = useSection(calendarSlice, (s) => s.calendar.data, initial)
  const startApply = (changes: CalendarChange[], done = t('saved')) => save('calendar', async () => { unwrap(await supaApplyCalendar(browserDb(), changes)) }, done)
  return { calendar, isSaving: isBusy('calendar'), notify, startApply }
}
