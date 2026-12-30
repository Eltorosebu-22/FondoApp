import { useTranslations } from 'next-intl'
import { useCallback, useRef, useState } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaDraftWorkout, supaReadAiUsage } from '@/packages/supabase/services/apiAi'
import type { AiDraftInterface, AiUsageInterface } from '@/packages/types/AiDraftInterface'
import { describeError } from '@/packages/utils/errors'
import type { AppError } from '@/packages/utils/result'
import { unwrap } from '@/packages/utils/result'
import { useAppStore } from './useAppStore'

const KNOWN = ['timeout', 'unavailable', 'refusal', 'too_long', 'invalid', 'expired', 'pending'] as const
type Known = (typeof KNOWN)[number]

// El texto y el error viven solo en la pantalla: si falla, no se pierde nada.
export const useAiDraftStore = () => {
  const t = useTranslations('builder.ai')
  const common = useTranslations('common.error')
  const { attempt, isBusy } = useAppStore()
  const [text, setText] = useState('')
  const [usage, setUsage] = useState<AiUsageInterface | null>(null)
  const [problem, setProblem] = useState('')
  const request = useRef({ text: '', id: '' })

  const startReadUsage = useCallback(() => attempt('ai-usage', async () => { setUsage(unwrap(await supaReadAiUsage(browserDb()))) }), [attempt])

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
        return
      }
      draft = answer.data
      request.current.id = ''
      setText('')
    })
    return draft
  }
  return { text, setText, usage, problem, isLoading: isBusy('ai-usage'), isDrafting: isBusy('ai'), startReadUsage, startDraft }
}
