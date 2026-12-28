import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/packages/types/database'
import { SUPABASE_KEY, SUPABASE_URL } from './env'

// createBrowserClient devuelve siempre la misma instancia en el navegador.
export const browserDb = () => createBrowserClient<Database>(SUPABASE_URL, SUPABASE_KEY)

export type Db = ReturnType<typeof browserDb>
