import { createEventInCalendarAsync, requestCalendarPermissionsAsync } from 'expo-calendar/legacy'
import { useState } from 'react'
import { Platform } from 'react-native'
import type { AppointmentInterface } from '@/packages/types/AppointmentInterface'

// Abre la pantalla de evento nuevo del teléfono, ya llena: la persona lo guarda. Afondo no lee su calendario.
export const useAddToCalendar = () => {
  const [state, setState] = useState<'idle' | 'added' | 'failed'>('idle')
  const startAdd = async (item: AppointmentInterface, title: string, location: string) => {
    setState('idle')
    try {
      // Desde iOS 17 y en Android no hace falta permiso.
      if (Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) < 17 && !(await requestCalendarPermissionsAsync()).granted) return setState('failed')
      const { action } = await createEventInCalendarAsync({ title, location, startDate: new Date(item.startsAt), endDate: new Date(item.endsAt) })
      if (action !== 'canceled') setState('added')
    } catch {
      setState('failed')
    }
  }
  return { canAdd: Platform.OS !== 'web', state, startAdd }
}
