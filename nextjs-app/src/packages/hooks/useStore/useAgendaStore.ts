import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import { supaCancelAppointment, supaCreateAppointment, supaMoveAppointment, supaRespondAppointment, supaRespondMove, type AppointmentForm } from '@/packages/supabase/services/apiAppointments'
import { agendaSlice } from '@/packages/store/slices/agenda.slice'
import type { AgendaInterface } from '@/packages/types/AppointmentInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useAgendaStore = (initial: AgendaInterface) => {
  const t = useTranslations('appointments')
  const { data: agenda, save, isBusy, notify } = useSection(agendaSlice, (s) => s.agenda.data, initial)
  // id: lo pone el formulario al abrirse. Si se corta la red y reintenta, no se agenda dos veces.
  const startCreate = (id: string, athleteId: string, form: AppointmentForm, typeId: string | null, weeks: number) =>
    save('appointment', async () => { unwrap(await supaCreateAppointment(browserDb(), id, athleteId, form, typeId, weeks)) }, t('created', { count: weeks }))
  const startMove = (id: string, form: AppointmentForm) => save('appointment', async () => { unwrap(await supaMoveAppointment(browserDb(), id, form)) }, t('moved'))
  const startRespond = (id: string, accept: boolean) => save(id, async () => { unwrap(await supaRespondAppointment(browserDb(), id, accept)) }, t(accept ? 'accepted' : 'declined'))
  // La hora va en la respuesta: si pidió otra mientras tanto, no se acepta sin verla.
  const startRespondMove = (id: string, startsAt: string, accept: boolean) => save(id, async () => { unwrap(await supaRespondMove(browserDb(), id, startsAt, accept)) }, t(accept ? 'moveAccepted' : 'moveDeclined'))
  const startCancel = (id: string, following: boolean) => save('cancel', async () => { unwrap(await supaCancelAppointment(browserDb(), id, following)) }, t('cancelled'))
  return { agenda, isBusy, notify, startCreate, startMove, startRespond, startRespondMove, startCancel }
}
