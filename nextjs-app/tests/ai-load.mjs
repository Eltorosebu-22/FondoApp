// Permite que Node abra la función de IA con las librerías de nextjs-app.
import { registerHooks } from 'node:module'
registerHooks({ resolve: (name, context, next) => (/^(zod|@anthropic-ai\/sdk)/.test(name) && context.parentURL?.includes('/supabase/') ? next(name, { ...context, parentURL: import.meta.url }) : next(name, context)) })
const at = '../../supabase/functions/ai-workout-draft/'
export const [{ ask }, { convert, clean }, { readAnswer }, { userMessage, SYSTEM }] = await Promise.all(['ask.ts', 'convert.ts', 'answer.ts', 'prompt.ts'].map((file) => import(at + file)))
