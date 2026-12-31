import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supaBookingsLeft, supaFreeSlots } from '@/packages/supabase/services/apiAppointments'
import type { SlotInterface } from '@/packages/types/AppointmentInterface'
import { addDays, today } from '@/packages/utils/dates'
import { describeError } from '@/packages/utils/errors'
import { unwrap } from '@/packages/utils/result'

const DAYS = 14
const MAX_DAYS = 84 // lo más que un coach puede abrir

// Horas libres de un tipo de cita, de dos en dos semanas. No se guardan: cambian en cualquier momento.
export const useSlots = (typeId: string, moving?: string) => {
  const { t } = useTranslation()
  const [slots, setSlots] = useState<SlotInterface[]>([])
  const [until, setUntil] = useState(() => today())
  const [left, setLeft] = useState<{ day: string; count: number | null } | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const startLeft = useCallback(async (day: string) => {
    if (moving) return
    const { data, error: failed } = await supaBookingsLeft(typeId, day)
    if (!failed) setLeft({ day, count: data }) // es solo informativo: el límite lo cuida la base
  }, [typeId, moving])

  const startRead = useCallback(async (from: string, to: string, kept: SlotInterface[]) => {
    setIsLoading(true)
    setError('')
    try {
      const found = unwrap(await supaFreeSlots(typeId, from, to, moving))
      setSlots([...kept, ...found])
      setUntil(to)
      if (!kept.length) startLeft(found.length ? today(new Date(found[0].startsAt)) : today())
    } catch (raw) {
      const known = describeError(raw)
      setError('text' in known ? known.text : t(known.key === 'network' ? 'appointments.offline' : known.key === 'forbidden' ? 'appointments.closed' : `error.${known.key}`))
    } finally {
      setIsLoading(false)
    }
  }, [typeId, moving, startLeft, t])

  const startFirst = useCallback(() => startRead(today(), addDays(today(), DAYS), []), [startRead])
  useEffect(() => { const first = setTimeout(startFirst, 0); return () => clearTimeout(first) }, [startFirst])
  const startMore = () => startRead(addDays(until, 1), addDays(until, DAYS), slots)
  const hasMore = until < addDays(today(), MAX_DAYS)
  return { slots, until, left, isLoading, error, hasMore, startFirst, startMore, startLeft }
}
