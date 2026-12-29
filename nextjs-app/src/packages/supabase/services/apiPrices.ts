import { createClient } from '@supabase/supabase-js'
import type { PublicPriceInterface } from '@/packages/types/BillingInterface'
import { run, type Result } from '@/packages/utils/result'
import { SUPABASE_KEY, SUPABASE_URL } from '../env'

// Sin sesión ni cookies: es lo único que la base entrega a quien no tiene cuenta (ADR-057).
export const supaGetPublicPrices = (): Promise<Result<PublicPriceInterface[]>> =>
  run(createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } }).rpc('get_public_prices'))
