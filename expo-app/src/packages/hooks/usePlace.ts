import { useEffect, useState } from 'react'
import { supaPlace } from '@/packages/supabase/services/apiAppointments'
import type { PlaceInterface } from '@/packages/types/AppointmentInterface'

// Dirección o enlace de una cita aceptada. Si no llega, la cita se ve igual, sin ellos.
export const usePlace = (id: string, isOn: boolean) => {
  const [found, setFound] = useState<{ id: string; place: PlaceInterface | null }>()
  useEffect(() => {
    if (!isOn) return
    let isHere = true
    supaPlace(id).then(({ data }) => { if (isHere) setFound({ id, place: data }) })
    return () => { isHere = false }
  }, [id, isOn])
  return isOn && found?.id === id ? found.place : null
}
