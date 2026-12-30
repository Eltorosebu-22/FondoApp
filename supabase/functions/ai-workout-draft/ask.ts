import type Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { answerSchema, readAnswer, type Answer } from './answer.ts'
import { SYSTEM, userMessage, type PromptData } from './prompt.ts'

export class AskError extends Error {
  readonly code: 'refusal' | 'too_long' | 'invalid'
  constructor(code: AskError['code']) { super(code); this.code = code }
}
const FORMAT = zodOutputFormat(answerSchema)

// Una sola llamada, sin herramientas y sin reintentos: un reintento gastaría dos veces.
export const ask = async (client: Anthropic, model: string, maxTokens: number, data: PromptData): Promise<{ answer: Answer; input: number; output: number }> => {
  const response = await client.messages.create({
    model, max_tokens: maxTokens, system: SYSTEM,
    messages: [{ role: 'user', content: userMessage(data) }],
    output_config: { effort: 'low', format: FORMAT },
  }, { timeout: 60_000, maxRetries: 0 })
  if (response.stop_reason === 'refusal') throw new AskError('refusal')
  if (response.stop_reason === 'max_tokens') throw new AskError('too_long')
  if (response.stop_reason !== 'end_turn') throw new AskError('invalid')
  const text = response.content.map((part) => (part.type === 'text' ? part.text : '')).join('')
  try {
    return { answer: readAnswer(text), input: response.usage.input_tokens, output: response.usage.output_tokens }
  } catch {
    throw new AskError('invalid') // sin el detalle: podría traer texto del coach
  }
}
