import { useRouter, useSearchParams } from 'next/navigation'
import { browserDb } from '@/packages/supabase/client'
import { supaChangeProgram, supaReadProgram } from '@/packages/supabase/services/apiPrograms'
import { unwrap } from '@/packages/utils/result'
import { MAX_WEEKS } from '@/packages/utils/program'
import { useAppStore } from './useAppStore'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const within = (text: string | null, max: number) => { const n = Number(text); return Number.isInteger(n) && n >= 1 && n <= max ? n : null }

// La rutina se está creando para un día de un programa: al terminar se pone ahí y se regresa.
export const useProgramReturn = (workoutId: string) => {
  const router = useRouter()
  const query = useSearchParams()
  const { attempt, isBusy } = useAppStore()
  const [programId, week, weekday] = [query.get('programa'), within(query.get('semana'), MAX_WEEKS), within(query.get('dia'), 7)]
  const place = programId && UUID.test(programId) && week && weekday ? { programId, week, weekday } : null
  const startReturn = () => attempt('return', async () => {
    if (!place) return
    const program = unwrap(await supaReadProgram(browserDb(), place.programId))
    if (program) unwrap(await supaChangeProgram(browserDb(), program.id, program.version, crypto.randomUUID(), [{ op: 'add', id: crypto.randomUUID(), workout_id: workoutId, week: place.week, weekday: place.weekday }]))
    router.push(program ? `/rutinas/programas/${place.programId}` : '/rutinas/programas')
    router.refresh()
  })
  return { place, startReturn, isReturning: isBusy('return') }
}
