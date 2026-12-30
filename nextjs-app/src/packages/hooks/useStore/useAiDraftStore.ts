import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaDraftWorkout, supaReadAiUsage } from '@/packages/supabase/services/apiAi'
import { supaCreateWorkout } from '@/packages/supabase/services/apiWorkouts'
import { handDraft } from '@/packages/store/slices/builder.slice'
import type { AiDraftInterface, AiUsageInterface } from '@/packages/types/AiDraftInterface'
import { dayMonth } from '@/packages/utils/dates'
import { describeError } from '@/packages/utils/errors'
import type { AppError } from '@/packages/utils/result'
import { unwrap } from '@/packages/utils/result'
import { allItems } from '@/packages/utils/workout'
import { useAppDispatch, useAppStore } from './useAppStore'

const KNOWN = ['timeout', 'unavailable', 'refusal', 'too_long', 'invalid', 'expired', 'pending'] as const
type Known = (typeof KNOWN)[number]

// El texto y el error viven solo en la pantalla: si falla, no se pierde nada.
// isOpen: los usos se leen al abrir y después de cada intento.
export const useAiDraftStore = (isOpen: boolean) => {
  const router = useRouter()
  const dispatch = useAppDispatch()
  const t = useTranslations('builder.ai')
  const common = useTranslations('common.error')
  const { attempt, notify, isBusy } = useAppStore()
  const [text, setText] = useState('')
  const [usage, setUsage] = useState<AiUsageInterface | null>(null)
  const [problem, setProblem] = useState('')
  const request = useRef({ text: '', id: '' })
  const ready = useRef<{ text: string; draft: AiDraftInterface; id: string } | null>(null)

  const startReadUsage = useCallback(() => attempt('ai-usage', async () => { setUsage(unwrap(await supaReadAiUsage(browserDb()))) }), [attempt])
  useEffect(() => { if (isOpen) void startReadUsage() }, [isOpen, startReadUsage])

  const length = [...text.trim()].length
  const left = usage ? Math.max(usage.max - usage.used, 0) : 0
  const isTooLong = usage !== null && length > usage.max_input_chars
  const blocked = !usage ? '' : usage.max === 0 ? t('noPlan') : !usage.is_available ? t('problems.unavailable') : left === 0 ? t('noneLeft', { max: usage.max, date: dayMonth(usage.renews_on) }) : ''

  const explain = ({ code, message }: AppError) => {
    if (code === 'not_a_workout') return `${t('problems.not_a_workout')} ${message}`.trim()
    if ((KNOWN as readonly string[]).includes(code)) return t(`problems.${code as Known}`)
    const found = describeError({ code, message })
    return 'text' in found ? found.text : common(found.key)
  }
  const startDraft = async (weightUnit: 'kg' | 'lb'): Promise<AiDraftInterface | null> => {
    const clean = text.trim()
    // Mismo texto, mismo id: si se fue la señal, se recupera el borrador sin gastar otro uso.
    if (request.current.text !== clean || !request.current.id) request.current = { text: clean, id: crypto.randomUUID() }
    setProblem('')
    let draft: AiDraftInterface | null = null
    await attempt('ai', async () => {
      const answer = await supaDraftWorkout(browserDb(), request.current.id, clean, weightUnit)
      if (answer.error) {
        if (!['network', 'pending'].includes(answer.error.code)) request.current.id = ''
        setProblem(explain(answer.error))
        void startReadUsage()
        return
      }
      draft = answer.data
      request.current.id = ''
    })
    return draft
  }
  // Crea la rutina ya con el borrador listo y lo pasa al editor sin guardar.
  // Si solo falla crearla, volver a intentar usa el mismo borrador y no gasta otro uso.
  const startCreateWorkout = async (weightUnit: 'kg' | 'lb', discipline: string, names: Record<string, string>) => {
    const clean = text.trim()
    if (ready.current?.text !== clean) {
      const draft = await startDraft(weightUnit)
      if (!draft) return
      ready.current = { text: clean, draft, id: crypto.randomUUID() }
    }
    const { draft, id } = ready.current
    await attempt('ai', async () => {
      const found = [...new Set(allItems(draft.content).map((i) => names[i.exercise_id ?? ''] ?? draft.missing[i.key]?.name).filter(Boolean))].slice(0, 2).join(' y ')
      const title = found && found.length <= 120 ? found : t('untitled')
      unwrap(await supaCreateWorkout(browserDb(), id, title, discipline))
      dispatch(handDraft({ id, draft, text: clean }))
      notify(t(draft.content.blocks.length > 20 ? 'tooMany' : 'ready'))
      router.push(`/rutinas/${id}`)
      // Next conserva esta página al salir: al volver debe empezar vacía.
      ready.current = null
      setText('')
    })
  }
  const isDrafting = isBusy('ai')
  return { text, setText, usage, left, length, isTooLong, blocked, problem, isLoading: isBusy('ai-usage'), isDrafting, canDraft: length > 0 && !isTooLong && usage !== null && !blocked, startDraft, startCreateWorkout }
}
