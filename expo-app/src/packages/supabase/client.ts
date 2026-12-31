import './storage'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database'

// Públicas: la seguridad la pone RLS, no el secreto de esta llave.
export const db = createClient<Database>(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
  auth: { storage: localStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
})
